package internal

import (
	"path/filepath"
	"testing"
)

func freshStore(t *testing.T) *OrgKnowledgeStore {
	t.Helper()
	dir := t.TempDir()
	return NewOrgKnowledgeStore(filepath.Join(dir, "k.json"))
}

func TestOrgKnowledge_SetGetList(t *testing.T) {
	s := freshStore(t)

	// Empty store → list returns empty, get returns nil.
	got, err := s.List()
	if err != nil {
		t.Fatalf("List(): %v", err)
	}
	if len(got) != 0 {
		t.Errorf("expected 0 entries, got %d", len(got))
	}

	e, err := s.Get("nope")
	if err != nil || e != nil {
		t.Errorf("Get(missing) = (%v, %v), want (nil, nil)", e, err)
	}

	// Set + Get.
	if _, err := s.Set("dashboard-pattern", map[string]any{"cols": 12}, "User approved Apr 2026"); err != nil {
		t.Fatalf("Set: %v", err)
	}
	e, err = s.Get("dashboard-pattern")
	if err != nil {
		t.Fatalf("Get: %v", err)
	}
	if e == nil {
		t.Fatalf("Get returned nil after Set")
	}
	if e.Tag != "dashboard-pattern" {
		t.Errorf("tag = %q, want dashboard-pattern", e.Tag)
	}
	if e.Notes != "User approved Apr 2026" {
		t.Errorf("notes = %q", e.Notes)
	}
	if e.UpdatedAt == "" {
		t.Errorf("updatedAt should be set")
	}

	// Overwrite.
	if _, err := s.Set("dashboard-pattern", map[string]any{"cols": 16}, ""); err != nil {
		t.Fatalf("Set overwrite: %v", err)
	}
	e, _ = s.Get("dashboard-pattern")
	val, _ := e.Value.(map[string]any)
	if val["cols"] != float64(16) {
		t.Errorf("expected cols=16, got %v", val["cols"])
	}

	// List returns sorted.
	if _, err := s.Set("brand-blue", "#2563EB", ""); err != nil {
		t.Fatalf("Set: %v", err)
	}
	got, _ = s.List()
	if len(got) != 2 {
		t.Fatalf("expected 2 entries, got %d", len(got))
	}
	if got[0].Tag != "brand-blue" || got[1].Tag != "dashboard-pattern" {
		t.Errorf("entries not sorted: %v", got)
	}
}

func TestOrgKnowledge_Delete(t *testing.T) {
	s := freshStore(t)
	if _, err := s.Set("x", 1, ""); err != nil {
		t.Fatal(err)
	}
	found, err := s.Delete("x")
	if err != nil || !found {
		t.Errorf("Delete returned (%v, %v), want (true, nil)", found, err)
	}
	// Second delete reports not-found.
	found, err = s.Delete("x")
	if err != nil || found {
		t.Errorf("re-Delete returned (%v, %v), want (false, nil)", found, err)
	}
	// Verify it's gone.
	e, _ := s.Get("x")
	if e != nil {
		t.Errorf("entry should be gone after Delete")
	}
}

func TestOrgKnowledge_SetEmptyTagFails(t *testing.T) {
	s := freshStore(t)
	if _, err := s.Set("", "v", ""); err == nil {
		t.Errorf("expected error for empty tag")
	}
}

func TestOrgKnowledge_PersistsAcrossInstances(t *testing.T) {
	dir := t.TempDir()
	path := filepath.Join(dir, "k.json")

	s1 := NewOrgKnowledgeStore(path)
	if _, err := s1.Set("color", "#FF0000", "first session"); err != nil {
		t.Fatal(err)
	}

	// Simulate a fresh server start.
	s2 := NewOrgKnowledgeStore(path)
	e, err := s2.Get("color")
	if err != nil || e == nil {
		t.Fatalf("expected to find color after re-open, got (%v, %v)", e, err)
	}
	if e.Value != "#FF0000" {
		t.Errorf("value lost across instances: got %v", e.Value)
	}
}
