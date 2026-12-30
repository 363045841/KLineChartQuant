package server

import (
	"encoding/json"
	"io"
	"net/http"
	"net/http/httptest"
	"os"
	"path/filepath"
	"strings"
	"testing"

	"github.com/363045841/KLineChartQuant/apps/gateway/internal/config"
)

func TestGatewayProxyAndCORS(t *testing.T) {
	upstream := httptest.NewServer(http.HandlerFunc(func(w http.ResponseWriter, r *http.Request) {
		w.Header().Set("Content-Type", "application/json")
		switch r.URL.Path {
		case "/api/v2/market-data/sources/gotdx/probe":
			_, _ = io.WriteString(w, `{"data":{"status":"online","checkedAt":1},"requestId":"up-1"}`)
		case "/api/v2/market-data/instruments/search":
			body, _ := io.ReadAll(r.Body)
			_, _ = w.Write([]byte(`{"data":{"items":[],"searchedSources":["gotdx"],"failedSources":[]},"requestId":"up-2","echo":` + string(mustJSON(t, string(body))) + `}`))
		default:
			http.NotFound(w, r)
		}
	}))
	defer upstream.Close()

	cfg := config.Default()
	cfg.Connectors = map[string]config.ConnectorConfig{
		"gotdx": {
			ID:          "gotdx",
			DisplayName: "GOTDX",
			BaseURL:     upstream.URL,
			Sources:     []string{"gotdx"},
		},
	}
	cfg, err := config.Normalize(cfg)
	if err != nil {
		t.Fatal(err)
	}
	gateway := httptest.NewServer(New(cfg, filepath.Join(t.TempDir(), "gateway.json")))
	defer gateway.Close()

	optimisticPreflight, err := http.NewRequest(http.MethodOptions, gateway.URL+"/api/v2/market-data/sources/gotdx/probe", nil)
	if err != nil {
		t.Fatal(err)
	}
	optimisticPreflight.Header.Set("Origin", "http://localhost:5173")
	optimisticPreflight.Header.Set("Access-Control-Request-Method", "GET")
	optimisticPreflight.Header.Set("Access-Control-Request-Headers", "x-request-timeout-ms")
	preflightResponse, err := http.DefaultClient.Do(optimisticPreflight)
	if err != nil {
		t.Fatal(err)
	}
	defer preflightResponse.Body.Close()
	if preflightResponse.StatusCode != http.StatusNoContent {
		t.Fatalf("preflight status = %d", preflightResponse.StatusCode)
	}
	if got := preflightResponse.Header.Get("Access-Control-Allow-Origin"); got != "http://localhost:5173" {
		t.Fatalf("allow-origin = %q", got)
	}
	if got := preflightResponse.Header.Get("Access-Control-Allow-Headers"); got != "x-request-timeout-ms" {
		t.Fatalf("allow-headers = %q", got)
	}

	probeRequest, _ := http.NewRequest(http.MethodGet, gateway.URL+"/api/v2/market-data/sources/gotdx/probe", nil)
	probeRequest.Header.Set("Origin", "http://localhost:5173")
	probeResponse, err := http.DefaultClient.Do(probeRequest)
	if err != nil {
		t.Fatal(err)
	}
	defer probeResponse.Body.Close()
	if probeResponse.StatusCode != http.StatusOK {
		t.Fatalf("probe status = %d", probeResponse.StatusCode)
	}
	if got := probeResponse.Header.Get("Access-Control-Allow-Origin"); got != "http://localhost:5173" {
		t.Fatalf("probe allow-origin = %q", got)
	}

	searchResponse, err := http.Post(
		gateway.URL+"/api/v2/market-data/instruments/search",
		"application/json",
		strings.NewReader(`{"sourceId":"gotdx","keyword":"600","limit":5,"instrumentTypes":["stock"]}`),
	)
	if err != nil {
		t.Fatal(err)
	}
	defer searchResponse.Body.Close()
	var searchBody map[string]any
	if err := json.NewDecoder(searchResponse.Body).Decode(&searchBody); err != nil {
		t.Fatal(err)
	}
	if !strings.Contains(searchBody["echo"].(string), `"instrumentTypes":["stock"]`) {
		t.Fatalf("search body not forwarded: %v", searchBody)
	}

	unknownResponse, err := http.Get(gateway.URL + "/api/v2/market-data/sources/unknown/probe")
	if err != nil {
		t.Fatal(err)
	}
	defer unknownResponse.Body.Close()
	if unknownResponse.StatusCode != http.StatusBadRequest {
		t.Fatalf("unknown source status = %d", unknownResponse.StatusCode)
	}
}

func TestGatewayConfigAndNetworkPersistence(t *testing.T) {
	configPath := filepath.Join(t.TempDir(), "gateway.json")
	gateway := httptest.NewServer(New(config.Default(), configPath))
	defer gateway.Close()

	networkPut, err := http.NewRequest(http.MethodPut, gateway.URL+"/api/v2/connector/network",
		strings.NewReader(`{"mode":"manual","proxy":{"scheme":"http","host":"127.0.0.1","port":7890}}`))
	if err != nil {
		t.Fatal(err)
	}
	networkPut.Header.Set("Content-Type", "application/json")
	networkResponse, err := http.DefaultClient.Do(networkPut)
	if err != nil {
		t.Fatal(err)
	}
	defer networkResponse.Body.Close()
	if networkResponse.StatusCode != http.StatusNoContent {
		t.Fatalf("network PUT status = %d", networkResponse.StatusCode)
	}

	networkGet, err := http.Get(gateway.URL + "/api/v2/connector/network")
	if err != nil {
		t.Fatal(err)
	}
	defer networkGet.Body.Close()
	if got := networkGet.Header.Get("Access-Control-Allow-Origin"); got == "" {
		t.Fatal("control-plane response is missing CORS header")
	}
	var payload map[string]any
	if err := json.NewDecoder(networkGet.Body).Decode(&payload); err != nil {
		t.Fatal(err)
	}
	data := payload["data"].(map[string]any)
	if data["mode"] != "manual" {
		t.Fatalf("network mode = %v", data["mode"])
	}

	raw, err := os.ReadFile(configPath)
	if err != nil {
		t.Fatal(err)
	}
	if !strings.Contains(string(raw), `"mode": "manual"`) {
		t.Fatalf("network config was not persisted: %s", raw)
	}
}

func mustJSON(t *testing.T, value string) []byte {
	t.Helper()
	encoded, err := json.Marshal(value)
	if err != nil {
		t.Fatal(err)
	}
	return encoded
}
