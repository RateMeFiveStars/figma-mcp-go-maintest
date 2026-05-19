.PHONY: test test-go test-ts coverage coverage-go coverage-go-html coverage-ts build build-go build-ts build-ts-npm sync-version

build: build-go build-ts

build-go:
	go build -o bin/figma-mcp-go ./cmd/figma-mcp-go

build-ts:
	cd plugin && npm run build

build-ts-npm:
	cd plugin && npm run build

sync-version:
	node scripts/sync-version.js

test: test-go test-ts

test-go:
	go test ./...

test-ts:
	cd plugin && npm test

coverage: coverage-go coverage-ts

coverage-go:
	go test -coverprofile=bin/coverage.out ./... && go tool cover -func=bin/coverage.out

coverage-ts:
	cd plugin && npm run test:coverage
