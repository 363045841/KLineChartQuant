// Package server implements the single-entry HTTP gateway, CORS policy and V2 reverse proxy.
package server

import (
	"bytes"
	"context"
	"encoding/json"
	"errors"
	"fmt"
	"io"
	"net/http"
	"net/url"
	"regexp"
	"strings"
	"sync"
	"sync/atomic"
	"time"

	"github.com/363045841/KLineChartQuant/apps/gateway/internal/config"
)

const (
	configPath          = "/api/v2/gateway/config"
	networkPath         = "/api/v2/connector/network"
	networkTestPath     = "/api/v2/connector/network/test"
	marketDataPrefix    = "/api/v2/market-data/"
	gatewayBodyLimit    = 2 * 1024 * 1024
	upstreamTimeout     = 2 * time.Minute
	controlPlaneTimeout = 3 * time.Second
)

var headerTokenPattern = regexp.MustCompile(`^[!#$%&'*+\-.^_` + "`" + `|~0-9A-Za-z]+$`)

// Server owns mutable gateway configuration and serves the single frontend entry.
type Server struct {
	mu         sync.RWMutex
	cfg        config.Config
	routes     map[string]config.ConnectorConfig
	configPath string
	client     *http.Client
	requestSeq atomic.Uint64
}

// New creates a gateway server backed by the given configuration file.
func New(cfg config.Config, path string) *Server {
	normalized, err := config.Normalize(cfg)
	if err != nil {
		normalized = config.Default()
	}
	return &Server{
		cfg:        normalized,
		routes:     normalized.Routes(),
		configPath: path,
		client:     &http.Client{Transport: http.DefaultTransport, Timeout: 0},
	}
}

// ServeHTTP handles CORS, control-plane and market-data requests through one entry.
func (s *Server) ServeHTTP(w http.ResponseWriter, r *http.Request) {
	applyCORS(w, r)
	if r.Method == http.MethodOptions {
		w.WriteHeader(http.StatusNoContent)
		return
	}
	snapshot, routes := s.snapshot()
	switch {
	case r.URL.Path == configPath:
		s.handleConfig(w, r, snapshot)
	case r.URL.Path == networkPath:
		s.handleNetwork(w, r, snapshot)
	case r.URL.Path == networkTestPath:
		s.handleNetworkTest(w, r)
	case strings.HasPrefix(r.URL.Path, marketDataPrefix):
		s.handleMarketData(w, r, routes)
	default:
		writeJSON(w, http.StatusNotFound, errorEnvelope("NOT_FOUND", "Unknown gateway endpoint"))
	}
}

func (s *Server) snapshot() (config.Config, map[string]config.ConnectorConfig) {
	s.mu.RLock()
	defer s.mu.RUnlock()
	return s.cfg, s.routes
}

func (s *Server) handleConfig(w http.ResponseWriter, r *http.Request, current config.Config) {
	switch r.Method {
	case http.MethodGet:
		writeJSON(w, http.StatusOK, current)
	case http.MethodPut:
		var next config.Config
		if err := decodeJSONBody(r, &next); err != nil {
			writeJSON(w, http.StatusBadRequest, errorEnvelope("INVALID_REQUEST", err.Error()))
			return
		}
		normalized, err := config.Save(s.configPath, next)
		if err != nil {
			writeJSON(w, http.StatusBadRequest, errorEnvelope("INVALID_REQUEST", err.Error()))
			return
		}
		s.mu.Lock()
		s.cfg = normalized
		s.routes = normalized.Routes()
		s.mu.Unlock()
		writeJSON(w, http.StatusOK, normalized)
	default:
		writeJSON(w, http.StatusMethodNotAllowed, errorEnvelope("INVALID_REQUEST", "Method not allowed"))
	}
}

func (s *Server) handleNetwork(w http.ResponseWriter, r *http.Request, current config.Config) {
	switch r.Method {
	case http.MethodGet:
		writeJSON(w, http.StatusOK, map[string]any{
			"data":      current.Network,
			"requestId": s.nextRequestID(),
		})
	case http.MethodPut:
		var network json.RawMessage
		if err := decodeJSONBody(r, &network); err != nil {
			writeJSON(w, http.StatusBadRequest, errorEnvelope("INVALID_REQUEST", err.Error()))
			return
		}
		if err := config.ValidateNetwork(network); err != nil {
			writeJSON(w, http.StatusBadRequest, errorEnvelope("INVALID_REQUEST", err.Error()))
			return
		}
		next := current
		next.Network = network
		normalized, err := config.Save(s.configPath, next)
		if err != nil {
			writeJSON(w, http.StatusBadRequest, errorEnvelope("INVALID_REQUEST", err.Error()))
			return
		}
		s.mu.Lock()
		s.cfg = normalized
		s.mu.Unlock()
		s.broadcastNetwork(normalized)
		w.WriteHeader(http.StatusNoContent)
	default:
		writeJSON(w, http.StatusMethodNotAllowed, errorEnvelope("INVALID_REQUEST", "Method not allowed"))
	}
}

func (s *Server) handleNetworkTest(w http.ResponseWriter, r *http.Request) {
	if r.Method != http.MethodPost {
		writeJSON(w, http.StatusMethodNotAllowed, errorEnvelope("INVALID_REQUEST", "Method not allowed"))
		return
	}
	var network json.RawMessage
	if err := decodeJSONBody(r, &network); err != nil {
		writeJSON(w, http.StatusBadRequest, errorEnvelope("INVALID_REQUEST", err.Error()))
		return
	}
	if err := config.ValidateNetwork(network); err != nil {
		writeJSON(w, http.StatusBadRequest, errorEnvelope("INVALID_REQUEST", err.Error()))
		return
	}
	writeJSON(w, http.StatusOK, map[string]any{
		"data":      map[string]any{"status": "ok", "latencyMs": 0},
		"requestId": s.nextRequestID(),
	})
}

func (s *Server) handleMarketData(w http.ResponseWriter, r *http.Request, routes map[string]config.ConnectorConfig) {
	body, err := readBody(r)
	if err != nil {
		writeJSON(w, http.StatusRequestEntityTooLarge, errorEnvelope("INVALID_REQUEST", err.Error()))
		return
	}
	sourceID := sourceIDFromPath(r.URL.Path)
	if sourceID == "" {
		sourceID = sourceIDFromBody(body)
	}
	if sourceID == "" {
		writeJSON(w, http.StatusBadRequest, errorEnvelope("INVALID_REQUEST", "Market data request requires sourceId"))
		return
	}
	connector, ok := routes[sourceID]
	if !ok {
		writeJSON(w, http.StatusBadRequest, errorEnvelope("INVALID_REQUEST", fmt.Sprintf("Unknown sourceId: %s", sourceID)))
		return
	}
	s.proxy(w, r, body, connector)
}

func (s *Server) proxy(w http.ResponseWriter, r *http.Request, body []byte, connector config.ConnectorConfig) {
	target, err := url.Parse(connector.BaseURL)
	if err != nil {
		writeJSON(w, http.StatusBadGateway, errorEnvelope("UPSTREAM_UNAVAILABLE", "Invalid connector baseUrl"))
		return
	}
	target.Path = r.URL.Path
	target.RawQuery = r.URL.RawQuery
	ctx, cancel := context.WithTimeout(r.Context(), upstreamTimeout)
	defer cancel()
	request, err := http.NewRequestWithContext(ctx, r.Method, target.String(), bytes.NewReader(body))
	if err != nil {
		writeJSON(w, http.StatusBadGateway, errorEnvelope("UPSTREAM_UNAVAILABLE", err.Error()))
		return
	}
	copyRequestHeaders(request.Header, r.Header)
	response, err := s.client.Do(request)
	if err != nil {
		if errors.Is(r.Context().Err(), context.Canceled) {
			return
		}
		writeJSON(w, http.StatusBadGateway, errorEnvelope("UPSTREAM_UNAVAILABLE",
			fmt.Sprintf("Connector %s is unreachable: %v", connector.ID, err)))
		return
	}
	defer response.Body.Close()
	copyResponseHeaders(w.Header(), response.Header)
	w.WriteHeader(response.StatusCode)
	flusher, _ := w.(http.Flusher)
	buffer := make([]byte, 32*1024)
	for {
		read, readErr := response.Body.Read(buffer)
		if read > 0 {
			if _, writeErr := w.Write(buffer[:read]); writeErr != nil {
				return
			}
			if flusher != nil {
				flusher.Flush()
			}
		}
		if readErr != nil {
			return
		}
	}
}

func (s *Server) broadcastNetwork(cfg config.Config) {
	var wg sync.WaitGroup
	client := &http.Client{Timeout: controlPlaneTimeout}
	for _, connector := range cfg.Connectors {
		wg.Add(1)
		go func(connector config.ConnectorConfig) {
			defer wg.Done()
			request, err := http.NewRequest(http.MethodPut, connector.BaseURL+networkPath, bytes.NewReader(cfg.Network))
			if err != nil {
				return
			}
			request.Header.Set("Content-Type", "application/json")
			response, err := client.Do(request)
			if err != nil {
				return
			}
			_, _ = io.Copy(io.Discard, response.Body)
			_ = response.Body.Close()
		}(connector)
	}
	wg.Wait()
}

func (s *Server) nextRequestID() string {
	return fmt.Sprintf("gateway-%d", s.requestSeq.Add(1))
}

// applyCORS emits CORS headers on every response and mirrors validated requested headers on preflight.
func applyCORS(w http.ResponseWriter, r *http.Request) {
	origin := r.Header.Get("Origin")
	if origin == "" {
		origin = "*"
	} else {
		w.Header().Add("Vary", "Origin")
	}
	w.Header().Set("Access-Control-Allow-Origin", origin)
	w.Header().Set("Access-Control-Allow-Methods", "GET,POST,PUT,OPTIONS")
	requested := r.Header.Get("Access-Control-Request-Headers")
	if requested != "" && validHeaderList(requested) {
		w.Header().Set("Access-Control-Allow-Headers", requested)
		w.Header().Add("Vary", "Access-Control-Request-Headers")
	} else {
		w.Header().Set("Access-Control-Allow-Headers", "Content-Type, Accept, Authorization")
	}
	w.Header().Set("Access-Control-Max-Age", "600")
}

func validHeaderList(value string) bool {
	for _, part := range strings.Split(value, ",") {
		name := strings.TrimSpace(part)
		if name == "" || !headerTokenPattern.MatchString(name) {
			return false
		}
	}
	return true
}

func copyRequestHeaders(destination, source http.Header) {
	for key, values := range source {
		if isHopByHop(key) || strings.EqualFold(key, "Host") || strings.EqualFold(key, "Content-Length") ||
			strings.EqualFold(key, "Accept-Encoding") || strings.EqualFold(key, "Origin") {
			continue
		}
		for _, value := range values {
			destination.Add(key, value)
		}
	}
}

func copyResponseHeaders(destination, source http.Header) {
	for key, values := range source {
		if isHopByHop(key) || strings.EqualFold(key, "Content-Length") || strings.HasPrefix(strings.ToLower(key), "access-control-") {
			continue
		}
		for _, value := range values {
			destination.Add(key, value)
		}
	}
}

func isHopByHop(key string) bool {
	switch strings.ToLower(key) {
	case "connection", "keep-alive", "proxy-authenticate", "proxy-authorization", "te", "trailer", "transfer-encoding", "upgrade":
		return true
	default:
		return false
	}
}

func sourceIDFromPath(path string) string {
	prefix := marketDataPrefix + "sources/"
	if !strings.HasPrefix(path, prefix) {
		return ""
	}
	remainder := strings.TrimPrefix(path, prefix)
	if index := strings.IndexByte(remainder, '/'); index >= 0 {
		remainder = remainder[:index]
	}
	decoded, err := url.PathUnescape(remainder)
	if err != nil {
		return ""
	}
	return decoded
}

func sourceIDFromBody(body []byte) string {
	if len(body) == 0 {
		return ""
	}
	var payload struct {
		SourceID string `json:"sourceId"`
	}
	if json.Unmarshal(body, &payload) != nil {
		return ""
	}
	return payload.SourceID
}

func readBody(r *http.Request) ([]byte, error) {
	if r.Method == http.MethodGet || r.Method == http.MethodHead {
		return nil, nil
	}
	limited := io.LimitReader(r.Body, gatewayBodyLimit+1)
	body, err := io.ReadAll(limited)
	if err != nil {
		return nil, err
	}
	if len(body) > gatewayBodyLimit {
		return nil, errors.New("request body too large")
	}
	return body, nil
}

func decodeJSONBody(r *http.Request, target any) error {
	body, err := readBody(r)
	if err != nil {
		return err
	}
	if len(body) == 0 {
		return errors.New("request body is required")
	}
	if err := json.Unmarshal(body, target); err != nil {
		return fmt.Errorf("invalid JSON body: %w", err)
	}
	return nil
}

func writeJSON(w http.ResponseWriter, status int, body any) {
	w.Header().Set("Content-Type", "application/json; charset=utf-8")
	w.WriteHeader(status)
	_ = json.NewEncoder(w).Encode(body)
}

func errorEnvelope(code, message string) map[string]any {
	return map[string]any{
		"error": map[string]any{
			"code":      code,
			"message":   message,
			"retryable": false,
		},
		"requestId": fmt.Sprintf("gateway-%d", time.Now().UnixNano()),
	}
}
