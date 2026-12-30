// Package config owns the gateway configuration contract, defaults and atomic persistence.
package config

import (
	"encoding/json"
	"errors"
	"fmt"
	"net/url"
	"os"
	"path/filepath"
	"strings"

	protocol "github.com/363045841/KLineChartQuant/protocol/generated/go"
)

// DefaultPort is the default gateway listening port.
const DefaultPort = 8099

// DefaultPath is the default persisted gateway configuration path.
const DefaultPath = "data/gateway.json"

// ConnectorConfig describes one upstream Connector and the sources it serves.
type ConnectorConfig struct {
	ID          string   `json:"id"`
	DisplayName string   `json:"displayName"`
	BaseURL     string   `json:"baseUrl"`
	Sources     []string `json:"sources"`
}

// Config is the complete gateway configuration persisted as one snapshot.
type Config struct {
	Port       int                        `json:"port"`
	Connectors map[string]ConnectorConfig `json:"connectors"`
	Network    json.RawMessage            `json:"network"`
}

// Default returns the factory connector topology and network policy.
func Default() Config {
	return Config{
		Port: DefaultPort,
		Connectors: map[string]ConnectorConfig{
			"gotdx": {
				ID:          "gotdx",
				DisplayName: "GOTDX",
				BaseURL:     "http://127.0.0.1:8080",
				Sources:     []string{"gotdx"},
			},
			"binance": {
				ID:          "binance",
				DisplayName: "Binance Spot / Perp",
				BaseURL:     "http://127.0.0.1:8091",
				Sources:     []string{"binance"},
			},
			"baostock": {
				ID:          "baostock",
				DisplayName: "BaoStock / TradingView",
				BaseURL:     "http://127.0.0.1:8000",
				Sources:     []string{"baostock", "tradingview"},
			},
			"mt5": {
				ID:          "mt5",
				DisplayName: "MT5 (Exness)",
				BaseURL:     "http://127.0.0.1:8090",
				Sources:     []string{"mt5"},
			},
			"ths": {
				ID:          "ths",
				DisplayName: "同花顺 THS",
				BaseURL:     "http://127.0.0.1:8092",
				Sources:     []string{"ths"},
			},
			"usstock": {
				ID:          "usstock",
				DisplayName: "美股逐笔聚合",
				BaseURL:     "http://127.0.0.1:8096",
				Sources:     []string{"usstock"},
			},
		},
		Network: json.RawMessage(`{"mode":"direct"}`),
	}
}

// Load reads a persisted configuration; missing files fall back to Default.
func Load(path string) (Config, error) {
	data, err := os.ReadFile(path)
	if errors.Is(err, os.ErrNotExist) {
		return Normalize(Default())
	}
	if err != nil {
		return Config{}, fmt.Errorf("read gateway config: %w", err)
	}
	var cfg Config
	if err := json.Unmarshal(data, &cfg); err != nil {
		return Config{}, fmt.Errorf("decode gateway config: %w", err)
	}
	return Normalize(cfg)
}

// Normalize validates a configuration and fills absent fields from Default.
func Normalize(cfg Config) (Config, error) {
	def := Default()
	if cfg.Port == 0 {
		cfg.Port = def.Port
	}
	if cfg.Port < 1 || cfg.Port > 65535 {
		return Config{}, fmt.Errorf("gateway port must be between 1 and 65535")
	}
	if cfg.Connectors == nil {
		cfg.Connectors = def.Connectors
	}
	seenSources := make(map[string]struct{})
	for key, connector := range cfg.Connectors {
		if connector.ID == "" {
			connector.ID = key
		}
		if connector.ID != key {
			return Config{}, fmt.Errorf("gateway connector id mismatch for %s", key)
		}
		if strings.TrimSpace(connector.DisplayName) == "" {
			return Config{}, fmt.Errorf("gateway connector %s requires displayName", key)
		}
		if err := validateBaseURL(connector.BaseURL); err != nil {
			return Config{}, fmt.Errorf("gateway connector %s: %w", key, err)
		}
		if len(connector.Sources) == 0 {
			return Config{}, fmt.Errorf("gateway connector %s requires at least one source", key)
		}
		for _, source := range connector.Sources {
			if strings.TrimSpace(source) == "" {
				return Config{}, fmt.Errorf("gateway connector %s has an empty source id", key)
			}
			if _, exists := seenSources[source]; exists {
				return Config{}, fmt.Errorf("duplicate gateway source route: %s", source)
			}
			seenSources[source] = struct{}{}
		}
		cfg.Connectors[key] = connector
	}
	if len(cfg.Network) == 0 {
		cfg.Network = def.Network
	}
	if err := ValidateNetwork(cfg.Network); err != nil {
		return Config{}, err
	}
	return cfg, nil
}

// Save atomically writes a complete normalized configuration.
func Save(path string, cfg Config) (Config, error) {
	normalized, err := Normalize(cfg)
	if err != nil {
		return Config{}, err
	}
	data, err := json.MarshalIndent(normalized, "", "  ")
	if err != nil {
		return Config{}, fmt.Errorf("encode gateway config: %w", err)
	}
	data = append(data, '\n')
	if err := os.MkdirAll(filepath.Dir(path), 0o755); err != nil {
		return Config{}, fmt.Errorf("create gateway config directory: %w", err)
	}
	temp := fmt.Sprintf("%s.%d.tmp", path, os.Getpid())
	if err := os.WriteFile(temp, data, 0o644); err != nil {
		return Config{}, fmt.Errorf("write temporary gateway config: %w", err)
	}
	if err := os.Rename(temp, path); err != nil {
		return Config{}, fmt.Errorf("replace gateway config: %w", err)
	}
	return normalized, nil
}

// ValidateNetwork checks a ConnectorNetworkConfig using the generated V2 contract.
func ValidateNetwork(raw json.RawMessage) error {
	if len(raw) == 0 {
		return errors.New("gateway network config is required")
	}
	matches := 0
	var direct protocol.DirectConnectorNetworkConfig
	if json.Unmarshal(raw, &direct) == nil {
		matches++
	}
	var environment protocol.EnvironmentConnectorNetworkConfig
	if json.Unmarshal(raw, &environment) == nil {
		matches++
	}
	var manual protocol.ManualConnectorNetworkConfig
	if json.Unmarshal(raw, &manual) == nil {
		matches++
	}
	if matches != 1 {
		return errors.New("gateway network must match exactly one ConnectorNetworkConfig variant")
	}
	return nil
}

// Routes builds the sourceId to Connector lookup table.
func (c Config) Routes() map[string]ConnectorConfig {
	routes := make(map[string]ConnectorConfig)
	for _, connector := range c.Connectors {
		for _, source := range connector.Sources {
			routes[source] = connector
		}
	}
	return routes
}

// ValidateBaseURL accepts only absolute http(s) URLs without embedded credentials.
func validateBaseURL(value string) error {
	parsed, err := url.Parse(value)
	if err != nil || parsed.Host == "" {
		return errors.New("baseUrl must be an absolute http(s) URL")
	}
	if parsed.Scheme != "http" && parsed.Scheme != "https" {
		return errors.New("baseUrl must use http or https")
	}
	if parsed.User != nil {
		return errors.New("baseUrl must not contain credentials")
	}
	return nil
}
