// Command gateway runs the single-entry KCQ market-data gateway.
package main

import (
	"context"
	"errors"
	"flag"
	"fmt"
	"log"
	"net/http"
	"os"
	"os/signal"
	"syscall"
	"time"

	"github.com/363045841/KLineChartQuant/apps/gateway/internal/config"
	"github.com/363045841/KLineChartQuant/apps/gateway/internal/server"
)

func main() {
	configPath := flag.String("config", config.DefaultPath, "gateway config file path")
	port := flag.Int("port", 0, "override gateway listening port")
	flag.Parse()

	cfg, err := config.Load(*configPath)
	if err != nil {
		log.Fatalf("[gateway] %v", err)
	}
	if *port != 0 {
		cfg.Port = *port
		cfg, err = config.Normalize(cfg)
		if err != nil {
			log.Fatalf("[gateway] %v", err)
		}
	}

	httpServer := &http.Server{
		Addr:              fmt.Sprintf("127.0.0.1:%d", cfg.Port),
		Handler:           server.New(cfg, *configPath),
		ReadHeaderTimeout: 5 * time.Second,
	}
	errCh := make(chan error, 1)
	go func() {
		log.Printf("[gateway] listening on http://%s", httpServer.Addr)
		errCh <- httpServer.ListenAndServe()
	}()

	shutdown := make(chan os.Signal, 1)
	signal.Notify(shutdown, os.Interrupt, syscall.SIGTERM)
	select {
	case err := <-errCh:
		if !errors.Is(err, http.ErrServerClosed) {
			log.Fatalf("[gateway] %v", err)
		}
	case <-shutdown:
		ctx, cancel := context.WithTimeout(context.Background(), 5*time.Second)
		defer cancel()
		_ = httpServer.Shutdown(ctx)
	}
}
