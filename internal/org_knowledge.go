package internal

import (
	"encoding/json"
	"fmt"
	"os"
	"path/filepath"
	"sort"
	"sync"
	"time"
)

// Cross-session "org knowledge" store.  Lives on disk so it survives
// the user switching Figma files, restarting Figma, or restarting the
// Go server.  Distinct from `set_ai_state`, which lives in the .fig
// file (per-document and lost when the document is moved).
//
// Use this to remember things like:
//   - "dashboard layout the user signed off on once"
//   - "preferred font / brand color the user keeps choosing"
//   - "a Tailwind spec snippet they want reused across files"

// OrgKnowledgeEntry is one piece of stored knowledge.
type OrgKnowledgeEntry struct {
	Tag       string      `json:"tag"`
	Value     interface{} `json:"value"`
	Notes     string      `json:"notes,omitempty"`
	UpdatedAt string      `json:"updatedAt"`
}

// OrgKnowledgeStore persists entries to disk as JSON.  Safe for
// concurrent use.
type OrgKnowledgeStore struct {
	mu   sync.Mutex
	path string
}

// orgKnowledgeFilePath returns the default disk location for the
// knowledge file.  Override with $FIGMA_MCP_KNOWLEDGE_PATH (used in
// tests and for power users).
func orgKnowledgeFilePath() string {
	if env := os.Getenv("FIGMA_MCP_KNOWLEDGE_PATH"); env != "" {
		return env
	}
	home, err := os.UserHomeDir()
	if err != nil || home == "" {
		home = os.TempDir()
	}
	return filepath.Join(home, ".figma-mcp-go", "knowledge.json")
}

// NewOrgKnowledgeStore creates a store backed by the given file path
// (defaulting to ~/.figma-mcp-go/knowledge.json when empty).  The
// file is created on first write; reads return an empty map if the
// file doesn't exist.
func NewOrgKnowledgeStore(path string) *OrgKnowledgeStore {
	if path == "" {
		path = orgKnowledgeFilePath()
	}
	return &OrgKnowledgeStore{path: path}
}

func (s *OrgKnowledgeStore) read() (map[string]OrgKnowledgeEntry, error) {
	buf, err := os.ReadFile(s.path)
	if err != nil {
		if os.IsNotExist(err) {
			return map[string]OrgKnowledgeEntry{}, nil
		}
		return nil, err
	}
	if len(buf) == 0 {
		return map[string]OrgKnowledgeEntry{}, nil
	}
	out := map[string]OrgKnowledgeEntry{}
	if err := json.Unmarshal(buf, &out); err != nil {
		return nil, fmt.Errorf("knowledge file is not valid JSON (%s): %w", s.path, err)
	}
	return out, nil
}

func (s *OrgKnowledgeStore) write(entries map[string]OrgKnowledgeEntry) error {
	if err := os.MkdirAll(filepath.Dir(s.path), 0o755); err != nil {
		return err
	}
	buf, err := json.MarshalIndent(entries, "", "  ")
	if err != nil {
		return err
	}
	// Best-effort atomic-ish write: tmp + rename.
	tmp := s.path + ".tmp"
	if err := os.WriteFile(tmp, buf, 0o600); err != nil {
		return err
	}
	return os.Rename(tmp, s.path)
}

// Set creates or overwrites an entry.
func (s *OrgKnowledgeStore) Set(tag string, value interface{}, notes string) (OrgKnowledgeEntry, error) {
	if tag == "" {
		return OrgKnowledgeEntry{}, fmt.Errorf("tag is required")
	}
	s.mu.Lock()
	defer s.mu.Unlock()
	entries, err := s.read()
	if err != nil {
		return OrgKnowledgeEntry{}, err
	}
	entry := OrgKnowledgeEntry{
		Tag:       tag,
		Value:     value,
		Notes:     notes,
		UpdatedAt: time.Now().UTC().Format(time.RFC3339),
	}
	entries[tag] = entry
	if err := s.write(entries); err != nil {
		return OrgKnowledgeEntry{}, err
	}
	return entry, nil
}

// Get returns a single entry by tag, or (nil, nil) if absent.
func (s *OrgKnowledgeStore) Get(tag string) (*OrgKnowledgeEntry, error) {
	s.mu.Lock()
	defer s.mu.Unlock()
	entries, err := s.read()
	if err != nil {
		return nil, err
	}
	if e, ok := entries[tag]; ok {
		return &e, nil
	}
	return nil, nil
}

// List returns all entries sorted by tag.
func (s *OrgKnowledgeStore) List() ([]OrgKnowledgeEntry, error) {
	s.mu.Lock()
	defer s.mu.Unlock()
	entries, err := s.read()
	if err != nil {
		return nil, err
	}
	out := make([]OrgKnowledgeEntry, 0, len(entries))
	for _, e := range entries {
		out = append(out, e)
	}
	sort.Slice(out, func(i, j int) bool { return out[i].Tag < out[j].Tag })
	return out, nil
}

// Delete removes an entry by tag.  Returns (found, err).
func (s *OrgKnowledgeStore) Delete(tag string) (bool, error) {
	s.mu.Lock()
	defer s.mu.Unlock()
	entries, err := s.read()
	if err != nil {
		return false, err
	}
	if _, ok := entries[tag]; !ok {
		return false, nil
	}
	delete(entries, tag)
	if err := s.write(entries); err != nil {
		return false, err
	}
	return true, nil
}
