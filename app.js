"use strict";

const COLORS = ["yellow", "green", "blue", "pink", "purple"];
const STORAGE_KEY = "note-keeper-notes";

function normalizeTags(raw) {
  const seen = new Set();
  const tags = [];
  for (const part of String(raw || "").split(",")) {
    const tag = part.trim().toLowerCase().replace(/^#/, "");
    if (tag && !seen.has(tag)) { seen.add(tag); tags.push(tag); }
  }
  return tags.slice(0, 8);
}

function makeNote(input, now) {
  const title = String(input.title || "").trim();
  const body = String(input.body || "").trim();
  if (!title && !body) return null;
  const ts = typeof now === "number" ? now : Date.now();
  return {
    id: input.id || ("n" + ts.toString(36) + Math.random().toString(36).slice(2, 7)),
    title: title || "Untitled note",
    body,
    tags: normalizeTags(Array.isArray(input.tags) ? input.tags.join(",") : input.tags),
    color: COLORS.includes(input.color) ? input.color : "yellow",
    pinned: Boolean(input.pinned),
    createdAt: input.createdAt || ts,
    updatedAt: ts,
  };
}

function wordCount(text) {
  const words = String(text || "").trim().split(/\s+/).filter(Boolean);
  return String(text || "").trim() ? words.length : 0;
}

function filterNotes(notes, query) {
  const q = String(query || "").trim().toLowerCase();
  if (!q) return notes.slice();
  return notes.filter(n =>
    n.title.toLowerCase().includes(q) ||
    n.body.toLowerCase().includes(q) ||
    n.tags.some(t => t.includes(q)));
}

function sortNotes(notes, mode) {
  const by = {
    updated: (a, b) => b.updatedAt - a.updatedAt,
    created: (a, b) => b.createdAt - a.createdAt,
    title: (a, b) => a.title.localeCompare(b.title),
  }[mode] || ((a, b) => b.updatedAt - a.updatedAt);
  return notes.slice().sort((a, b) =>
    (Number(b.pinned) - Number(a.pinned)) || by(a, b));
}

function summarize(notes) {
  return {
    total: notes.length,
    pinned: notes.filter(n => n.pinned).length,
    words: notes.reduce((sum, n) => sum + wordCount(n.title) + wordCount(n.body), 0),
    tags: new Set(notes.flatMap(n => n.tags)).size,
  };
}

function notesToText(notes) {
  return sortNotes(notes, "updated").map(n => {
    const head = (n.pinned ? "📌 " : "") + n.title +
      (n.tags.length ? "  [" + n.tags.map(t => "#" + t).join(" ") + "]" : "");
    return n.body ? head + "\n" + n.body : head;
  }).join("\n\n");
}

if (typeof module !== "undefined" && module.exports) {
  module.exports = { COLORS, normalizeTags, makeNote, wordCount, filterNotes, sortNotes, summarize, notesToText };
}

if (typeof document !== "undefined") {
  const $ = id => document.getElementById(id);
  let notes = [];
  try { notes = JSON.parse(localStorage.getItem(STORAGE_KEY) || "[]"); } catch (e) { notes = []; }
  if (!Array.isArray(notes)) notes = [];
  let editingId = null;

  function persist() { localStorage.setItem(STORAGE_KEY, JSON.stringify(notes)); }

  function fmtDate(ts) {
    return new Date(ts).toLocaleString(undefined,
      { day: "2-digit", month: "2-digit", year: "numeric", hour: "2-digit", minute: "2-digit" });
  }

  function render() {
    const visible = sortNotes(filterNotes(notes, $("searchInput").value), $("sortSelect").value);
    const s = summarize(notes);
    $("statsText").textContent = notes.length
      ? `${s.total} note${s.total === 1 ? "" : "s"} · ${s.pinned} pinned · ${s.words} words · ${s.tags} tag${s.tags === 1 ? "" : "s"}` +
        (visible.length !== notes.length ? ` · showing ${visible.length}` : "")
      : "";
    $("emptyText").textContent = notes.length
      ? (visible.length ? "" : "No notes match your search.")
      : "No notes yet — write one above, or load the samples.";
    const grid = $("noteGrid");
    grid.innerHTML = "";
    for (const note of visible) {
      const el = document.createElement("article");
      el.className = "note " + note.color;

      const h = document.createElement("h2");
      h.textContent = (note.pinned ? "📌 " : "") + note.title;
      el.appendChild(h);

      if (note.body) {
        const p = document.createElement("p");
        p.textContent = note.body;
        el.appendChild(p);
      }
      if (note.tags.length) {
        const tags = document.createElement("p");
        tags.className = "tags";
        tags.textContent = note.tags.map(t => "#" + t).join("  ");
        el.appendChild(tags);
      }
      const meta = document.createElement("p");
      meta.className = "meta";
      meta.textContent = "Updated " + fmtDate(note.updatedAt) + " · " +
        (wordCount(note.title) + wordCount(note.body)) + " words";
      el.appendChild(meta);

      const actions = document.createElement("div");
      actions.className = "actions";
      const mkBtn = (label, fn) => {
        const b = document.createElement("button");
        b.type = "button"; b.className = "ghost small"; b.textContent = label;
        b.addEventListener("click", fn);
        actions.appendChild(b);
      };
      mkBtn(note.pinned ? "Unpin" : "Pin", () => {
        note.pinned = !note.pinned; note.updatedAt = Date.now(); persist(); render();
      });
      mkBtn("Edit", () => {
        editingId = note.id;
        $("titleInput").value = note.title;
        $("bodyInput").value = note.body;
        $("tagsInput").value = note.tags.join(", ");
        $("colorSelect").value = note.color;
        $("saveBtn").textContent = "Save changes";
        $("cancelEditBtn").hidden = false;
        $("titleInput").focus();
        window.scrollTo({ top: 0, behavior: "smooth" });
      });
      mkBtn("Delete", () => {
        notes = notes.filter(n => n.id !== note.id);
        if (editingId === note.id) resetForm();
        persist(); render();
      });
      el.appendChild(actions);
      grid.appendChild(el);
    }
  }

  function resetForm() {
    editingId = null;
    $("noteForm").reset();
    $("saveBtn").textContent = "Add note";
    $("cancelEditBtn").hidden = true;
  }

  $("noteForm").addEventListener("submit", e => {
    e.preventDefault();
    const input = {
      title: $("titleInput").value,
      body: $("bodyInput").value,
      tags: $("tagsInput").value,
      color: $("colorSelect").value,
    };
    if (editingId) {
      const existing = notes.find(n => n.id === editingId);
      if (existing) {
        const updated = makeNote({ ...input, id: existing.id, pinned: existing.pinned, createdAt: existing.createdAt });
        if (!updated) return;
        Object.assign(existing, updated);
      }
    } else {
      const note = makeNote(input);
      if (!note) { $("copyText").textContent = "Write a title or some text first."; return; }
      notes.push(note);
    }
    $("copyText").textContent = "";
    resetForm(); persist(); render();
  });

  $("cancelEditBtn").addEventListener("click", resetForm);
  $("searchInput").addEventListener("input", render);
  $("sortSelect").addEventListener("change", render);

  $("sampleBtn").addEventListener("click", () => {
    const now = Date.now();
    const samples = [
      { title: "Groceries", body: "Eggs, rice, coffee, spinach, and chili sauce.", tags: "home, shopping", color: "green", pinned: true },
      { title: "TOEIC vocabulary", body: "deadline = hạn chót · invoice = hóa đơn · schedule = lịch trình", tags: "study, toeic", color: "blue" },
      { title: "Weekend idea", body: "Try the new café near the lake, then a sunset walk.", tags: "ideas", color: "pink" },
    ];
    samples.forEach((s, i) => notes.push(makeNote(s, now - i * 60000)));
    persist(); render();
  });

  $("exportBtn").addEventListener("click", () => {
    const blob = new Blob([JSON.stringify(notes, null, 2)], { type: "application/json" });
    const a = document.createElement("a");
    a.href = URL.createObjectURL(blob);
    a.download = "notes.json";
    a.click();
    URL.revokeObjectURL(a.href);
  });

  $("copyBtn").addEventListener("click", async () => {
    if (!notes.length) { $("copyText").textContent = "Nothing to copy yet."; return; }
    try {
      await navigator.clipboard.writeText(notesToText(notes));
      $("copyText").textContent = "Copied " + notes.length + " notes to the clipboard.";
    } catch (e) {
      $("copyText").textContent = "Copy failed — your browser blocked clipboard access.";
    }
  });

  render();
}
