const upload = document.getElementById("video-upload");
const container = document.getElementById("video-container");
const tagTabs = document.getElementById("tag-tabs");
const fileList = document.getElementById("file-list");

const selectAll = document.getElementById("select-all");
const deleteSelected = document.getElementById("delete-selected");

const dialog = document.getElementById("preview-dialog");
const previewFolders = document.getElementById("preview-folders");
const previewContent = document.getElementById("preview-content");

let previewSpeed = 1;
let activeTag = null;
let previewTag = null;
let highlightedClipId = null;
let nextId = 1;

const clips = [];
const selectedClips = new Set();

const key = text => text.trim().toLowerCase();


// =========================
// CREATE ELEMENT
// =========================

function make(tag, className, text) {
  const el = document.createElement(tag);

  if (className) {
    el.className = className;
  }

  if (text !== undefined) {
    el.textContent = text;
  }

  if (tag === "button") {
    el.type = "button";
  }

  return el;
}


// =========================
// VIDEO LAZY LOADING
// =========================

function loadVideo(video) {
  if (!video.getAttribute("src")) {
    video.src = video.dataset.src;
  }
}

const videoObserver = new IntersectionObserver(entries => {
  entries.forEach(entry => {
    if (entry.isIntersecting) {
      loadVideo(entry.target);
      videoObserver.unobserve(entry.target);
    }
  });
}, {
  root: container,
  rootMargin: "200px"
});


// =========================
// PLAYBACK SPEED
// =========================

function setSpeed(rate) {
  previewSpeed = rate;

  clips.forEach(clip => {
    clip.video.playbackRate = rate;
  });

  document.querySelectorAll("[data-speed]").forEach(button => {
    const active = Number(button.dataset.speed) === rate;

    button.classList.toggle("active", active);
    button.setAttribute("aria-pressed", active);
  });
}

document.querySelectorAll("[data-speed]").forEach(button => {
  button.addEventListener("click", () => {
    setSpeed(Number(button.dataset.speed));
  });
});


// =========================
// UPLOAD BUTTON
// =========================

document.getElementById("upload-button").onclick = () => {
  upload.click();
};


// =========================
// VIDEO SELECTION
// =========================

function updateSelection() {
  clips.forEach(clip => {
    clip.checkbox.checked = selectedClips.has(clip.id);
  });

  const visible = getVisibleClips();

  const all =
    visible.length > 0 &&
    visible.every(clip => selectedClips.has(clip.id));

  selectAll.textContent = all
    ? "Deselect All"
    : "Select All";

  selectAll.disabled = visible.length === 0;
  deleteSelected.disabled = selectedClips.size === 0;
}


// Select all videos

selectAll.onclick = () => {
  const visible = getVisibleClips();

  const all = visible.every(clip => {
    return selectedClips.has(clip.id);
  });

  visible.forEach(clip => {
    if (all) {
      selectedClips.delete(clip.id);
    } else {
      selectedClips.add(clip.id);
    }
  });

  updateSelection();
};


// =========================
// DELETE VIDEOS
// =========================

function removeClips(ids) {
  for (let i = clips.length - 1; i >= 0; i--) {
    const clip = clips[i];

    if (!ids.has(clip.id)) continue;

    videoObserver.unobserve(clip.video);

    clip.video.pause();
    clip.video.removeAttribute("src");
    clip.video.removeAttribute("data-src");
    clip.video.load();

    URL.revokeObjectURL(clip.url);

    clip.item.remove();
    selectedClips.delete(clip.id);

    if (highlightedClipId === clip.id) {
      highlightedClipId = null;
    }

    clips.splice(i, 1);
  }

  updateOrganizer();
}


// Delete multiple videos

deleteSelected.onclick = () => {
  if (
    selectedClips.size &&
    confirm(
      `Remove ${selectedClips.size} video(s) from this workspace?`
    )
  ) {
    removeClips(new Set(selectedClips));
  }
};


// =========================
// CREATE VIDEO TAGS
// =========================

function renderTags(clip) {

  const selectedTags = new Set(
    Array.from(
      clip.tagArea.querySelectorAll(".video-tag.selected")
    ).map(tag => tag.dataset.tagKey)
  );

  clip.tagArea.querySelectorAll(".video-tag").forEach(tag => {
    tag.remove();
  });

  clip.tags.forEach(name => {
    const tag = make("button", "video-tag", name);

    tag.title = "Select and press Delete to remove";
    tag.dataset.clipId = clip.id;
    tag.dataset.tagKey = key(name);

    tag.classList.toggle(
      "selected",
      selectedTags.has(key(name))
    );

    tag.setAttribute(
      "aria-pressed",
      selectedTags.has(key(name))
    );

    // Select or deselect tag

    tag.addEventListener("click", () => {
      const selected = tag.classList.toggle("selected");

      tag.setAttribute("aria-pressed", selected);
    });

    clip.tagArea.append(tag);
  });
}


// =========================
// ADD TAG INPUT
// =========================

function openTagInput(clip, button) {
  const existing = clip.tagArea.querySelector("input");

  if (existing) {
    existing.focus();
    return;
  }

  const input = make("input", "tag-input");

  input.type = "text";
  input.placeholder = "Tag name";
  input.setAttribute("aria-label", "Tag name");

  button.after(input);
  input.focus();

  input.addEventListener("keydown", event => {
    if (event.isComposing) return;

    // Create tag

    if (event.key === "Enter") {
      event.preventDefault();

      const name = input.value.trim();

      const duplicate = clip.tags.some(tag => {
        return key(tag) === key(name);
      });

      if (name && !duplicate) {
        clip.tags.push(name);
        renderTags(clip);
      }

      input.remove();
      updateOrganizer();
      button.focus();
    }

    // Cancel input

    else if (event.key === "Escape") {
      event.stopPropagation();

      input.remove();
      button.focus();
    }
  });
}


// =========================
// CREATE VIDEO CARD
// =========================

function addClip(file) {
  const clip = {
    id: nextId++,
    name: file.name,
    url: URL.createObjectURL(file),
    tags: [],
    note: ""
  };


  // Video card

  const item = make("article", "video-item");

  item.dataset.clipId = clip.id;


  // Selection checkbox

  const checkbox = make("input", "video-select");

  checkbox.type = "checkbox";

  checkbox.setAttribute(
    "aria-label",
    `Select ${file.name}`
  );

  checkbox.onchange = () => {
    if (checkbox.checked) {
      selectedClips.add(clip.id);
    } else {
      selectedClips.delete(clip.id);
    }

    updateSelection();
  };


  // Video player

  const video = make("video", "preview-video");

  video.muted = true;
  video.playsInline = true;
  video.controls = true;
  video.preload = "metadata";
  video.dataset.src = clip.url;
  video.playbackRate = previewSpeed;


  // Pause other videos

  video.addEventListener("play", () => {
    clips.forEach(other => {
      if (other.video !== video) {
        other.video.pause();
      }
    });
  });


  // Hover to play

  video.addEventListener("mouseenter", () => {
    loadVideo(video);

    video.playbackRate = previewSpeed;

    video.play().catch(error => {
      if (error.name !== "AbortError") {
        console.error("Playback error:", error);
      }
    });
  });


  // Leave to pause and reset

  video.addEventListener("mouseleave", () => {
    video.pause();

    if (video.readyState > 0) {
      video.currentTime = 0;
    }
  });


  // Video loading error

  video.addEventListener("error", () => {
    video.title =
      "This browser may not support the video format.";

    console.error(
      "Video loading error:",
      file.name,
      video.error
    );
  });


  // File information

  const info = make("div", "video-info");

  const filename = make(
    "p",
    "video-filename",
    file.name
  );


  // Individual delete button

  const del = make(
    "button",
    "delete-button",
    "Delete"
  );

  del.onclick = () => {
    removeClips(new Set([clip.id]));
  };

  info.append(filename, del);


  // Tag container

  const tagArea = make("div", "tag-container");

  const addTag = make(
    "button",
    "addingTag-button",
    "+ Add Tags"
  );

  tagArea.append(addTag);


  // Save elements to clip

  Object.assign(clip, {
    item,
    video,
    checkbox,
    tagArea
  });


  // Open tag input

  addTag.onclick = () => {
    openTagInput(clip, addTag);
  };


  // Assemble video card

  item.append(
    checkbox,
    video,
    info,
    tagArea
  );


  // Add clip to array

  clips.push(clip);


  // Display video

  container.append(item);

  videoObserver.observe(video);
}


// =========================
// UPLOAD MULTIPLE VIDEOS
// =========================

upload.addEventListener("change", event => {
  Array.from(event.target.files).forEach(file => {
    if (
      file.type.startsWith("video/") ||
      /\.(mp4|mov|webm|m4v|avi|mkv)$/i.test(file.name)
    ) {
      addClip(file);
    }
  });

  upload.value = "";

  // New videos have no tags yet, so show All

  activeTag = null;

  updateOrganizer();
});


// =========================
// GET ALL TAGS
// =========================

function getAllTags() {
  const tags = new Map();

  clips.forEach(clip => {
    clip.tags.forEach(tag => {
      if (!tags.has(key(tag))) {
        tags.set(key(tag), tag);
      }
    });
  });

  return tags;
}


// =========================
// FILTER BY TAG
// =========================

function getClipsByTag(tagValue) {
  return clips.filter(clip => {
    return (
      tagValue === null ||
      clip.tags.some(tag => key(tag) === tagValue)
    );
  });
}

function getVisibleClips() {
  return getClipsByTag(activeTag);
}


// =========================
// FILTER VIDEOS IN MIDDLE PANEL
// =========================

function filterVideos() {

  const visibleIds = new Set(
    getVisibleClips().map(clip => clip.id)
  );

  clips.forEach(clip => {
    const show = visibleIds.has(clip.id);

    clip.item.hidden = !show;

    // Hidden videos stop playing and leave the selection

    if (!show) {
      clip.video.pause();
      selectedClips.delete(clip.id);
    }
  });
}


// =========================
// RIGHT PANEL TAG TABS
// =========================

function renderTabs() {

  const tags = getAllTags();

  // Reset filter if tag no longer exists

  if (
    activeTag !== null &&
    !tags.has(activeTag)
  ) {
    activeTag = null;
  }

  tagTabs.replaceChildren();

  // Create All and tag buttons

  [[null, "All"], ...tags.entries()].forEach(
    ([value, label]) => {

      const tab = make(
        "button",
        "tag-tab",
        label
      );

      tab.classList.toggle(
        "active",
        value === activeTag
      );

      tab.setAttribute(
        "aria-pressed",
        value === activeTag
      );

      // Filter right panel

      tab.onclick = () => {
        activeTag = value;

        renderTabs();
        renderNotes();
        filterVideos();
        updateSelection();

        container.scrollTop = 0;
      };

      tagTabs.append(tab);
    }
  );
}


// =========================
// HIGHLIGHT MATCHING VIDEO
// =========================

function highlightClip(clip) {

  highlightedClipId = clip.id;

  // Remove previous highlights

  document.querySelectorAll(".video-item").forEach(item => {
    item.classList.remove("highlighted");
  });

  document.querySelectorAll(".file-list-item").forEach(item => {
    item.classList.remove("highlighted");
  });

  // Highlight matching video

  clip.item.classList.add("highlighted");

  const matchingCard = fileList.querySelector(
    `[data-clip-id="${clip.id}"]`
  );

  if (matchingCard) {
    matchingCard.classList.add("highlighted");
  }

  // Scroll to matching video

  clip.item.scrollIntoView({
    behavior: "smooth",
    block: "center"
  });
}


// =========================
// RIGHT PANEL NOTES
// =========================

function renderNotes() {

  fileList.replaceChildren();

  const visible = getVisibleClips();

  visible.forEach(clip => {

    // Note card

    const card = make(
      "article",
      "file-list-item"
    );

    card.dataset.clipId = clip.id;

    card.classList.toggle(
      "highlighted",
      highlightedClipId === clip.id
    );

    const heading = make(
      "div",
      "note-heading"
    );


    // File name

    const filename = make(
      "button",
      "file-link",
      clip.name
    );

    heading.append(filename);


    // Click card to locate video

    card.addEventListener("click", event => {

      // Do not scroll while editing a note

      if (event.target.closest(".note-input")) {
        return;
      }

      highlightClip(clip);
    });


    // Display video tags

    const tags = make("div", "note-tags");

    clip.tags.forEach(name => {

      const tag = make(
        "span",
        "note-tag",
        name
      );

      tag.classList.toggle(
        "active",
        key(name) === activeTag
      );

      tags.append(tag);
    });

    heading.append(tags);


    // Note input

    const note = make(
      "textarea",
      "note-input"
    );

    note.rows = 1;
    note.placeholder = "add note";
    note.value = clip.note;

    note.setAttribute(
      "aria-label",
      `Notes for ${clip.name}`
    );


    // Save note while typing

    note.oninput = () => {
      clip.note = note.value;
    };


    // Assemble note card

    card.append(heading, note);

    fileList.append(card);
  });
}


// =========================
// UPDATE ORGANIZER
// =========================

function updateOrganizer() {
  renderTabs();
  renderNotes();
  filterVideos();
  updateSelection();
}


// =========================
// LIST / GRID VIEW
// =========================

function setView(grid) {

  container.classList.toggle(
    "grid-view",
    grid
  );

  document.getElementById("list-view")
    .classList.toggle("active", !grid);

  document.getElementById("grid-view")
    .classList.toggle("active", grid);
}

document.getElementById("list-view").onclick = () => {
  setView(false);
};

document.getElementById("grid-view").onclick = () => {
  setView(true);
};


// =========================
// KEYBOARD SHORTCUTS
// =========================

document.addEventListener("keydown", event => {

  // Ignore shortcuts while typing

  if (
    event.isComposing ||
    event.ctrlKey ||
    event.metaKey ||
    event.altKey ||
    dialog.open ||
    event.target.closest(
      'input, textarea, select, [contenteditable="true"]'
    )
  ) {
    return;
  }


  // Number keys change playback speed

  if (/^[1-4]$/.test(event.key)) {
    setSpeed(Number(event.key));
  }


  // Get selected tags

  const selected = [
    ...container.querySelectorAll(
      ".video-tag.selected"
    )
  ];


  // Escape deselects tags

  if (event.key === "Escape") {
    selected.forEach(tag => {
      tag.classList.remove("selected");
      tag.setAttribute("aria-pressed", "false");
    });
  }


  // Delete selected tags

  if (
    (
      event.key === "Delete" ||
      event.key === "Backspace"
    ) &&
    selected.length
  ) {

    event.preventDefault();

    selected.forEach(tag => {

      const clip = clips.find(c => {
        return c.id === Number(tag.dataset.clipId);
      });

      if (clip) {
        clip.tags = clip.tags.filter(name => {
          return key(name) !== tag.dataset.tagKey;
        });
      }

      tag.remove();
    });

    updateOrganizer();
  }
});


// =========================
// PREVIEW FOLDERS
// =========================

function renderPreviewFolders() {

  previewFolders.replaceChildren();

  const tags = getAllTags();

  const folders = [
    [null, "All"],
    ...tags.entries()
  ];

  folders.forEach(([value, label]) => {

    const folder = make(
      "button",
      "preview-folder"
    );


    // Folder icon

    folder.innerHTML = `
      <svg viewBox="0 0 90 70">

        <rect
          x="3"
          y="5"
          width="34"
          height="35"
          rx="8"
        />

        <rect
          x="3"
          y="15"
          width="84"
          height="52"
          rx="8"
        />

      </svg>
    `;


    // Folder name

    const folderName = make(
      "span",
      "folder-name",
      label
    );

    folder.append(folderName);


    // Selected folder

    folder.classList.toggle(
      "active",
      previewTag === value
    );

    folder.setAttribute(
      "aria-pressed",
      previewTag === value
    );


    // Click folder to filter notes

    folder.onclick = () => {

      previewTag = value;

      renderPreviewFolders();
      renderPreviewNotes();
    };

    previewFolders.append(folder);
  });
}


// =========================
// RENDER PREVIEW NOTES
// =========================

function renderPreviewNotes() {

  previewContent.replaceChildren();

  const visible = getClipsByTag(previewTag);

  visible.forEach(clip => {

    // Individual note row

    const row = make(
      "div",
      "preview-note-row"
    );


    // Left side: filename

    const filename = make(
      "p",
      "preview-filename",
      clip.name
    );


    // Right side: note

    const note = make(
      "p",
      "preview-note-text",
      clip.note
    );


    // Assemble row

    row.append(filename, note);

    previewContent.append(row);
  });

  previewContent.scrollTop = 0;
}


// =========================
// OPEN PREVIEW
// =========================

document.getElementById("preview-button").onclick = () => {

  // Open currently selected tag

  previewTag = activeTag;


  // Pause videos

  clips.forEach(clip => {
    clip.video.pause();
  });


  // Render preview

  renderPreviewFolders();
  renderPreviewNotes();

  dialog.showModal();
};


// =========================
// CLOSE PREVIEW
// =========================

document.getElementById("close-preview").onclick = () => {
  dialog.close();
};


// =========================
// PNG EXPORT SETTINGS
// =========================

const EXPORT_WIDTH = 1080;
const EXPORT_SCALE = 2;
const EXPORT_PADDING = 60;
const EXPORT_FONT_SIZE = 24;
const EXPORT_LINE_HEIGHT = 31;
const EXPORT_MIN_ROW_HEIGHT = 125;


// =========================
// WRAP TEXT
// =========================

function wrapText(ctx, text, maxWidth) {
  const lines = [];

  String(text).split("\n").forEach(paragraph => {
    let line = "";

    const words = paragraph.split(" ");

    words.forEach((word, index) => {
      const part = index === 0 ? word : " " + word;

      if (ctx.measureText(line + part).width <= maxWidth) {
        line += part;
      } else {
        if (line.trim()) {
          lines.push(line.trimEnd());
        }

        line = "";

        // Handle long words and filenames
        for (const char of word) {
          if (
            ctx.measureText(line + char).width > maxWidth &&
            line
          ) {
            lines.push(line);
            line = "";
          }

          line += char;
        }
      }
    });

    lines.push(line);
  });

  return lines.length ? lines : [""];
}


// =========================
// CREATE NOTE PNG
// =========================

function createNotePNG(tagValue) {

  const visible = getClipsByTag(tagValue);

  const canvas = document.createElement("canvas");
  const ctx = canvas.getContext("2d");

  const contentWidth =
    EXPORT_WIDTH - EXPORT_PADDING * 2;

  // Filename: 40%, Notes: 60%
  const filenameWidth = contentWidth * 0.4;
  const noteWidth = contentWidth * 0.6;

  ctx.font = `${EXPORT_FONT_SIZE}px Arial`;


  // Calculate text wrapping and row heights

  const rows = visible.map(clip => {

    const filenameLines = wrapText(
      ctx,
      clip.name,
      filenameWidth - 30
    );

    const noteLines = wrapText(
      ctx,
      clip.note || "",
      noteWidth - 10
    );

    const lineCount = Math.max(
      filenameLines.length,
      noteLines.length
    );

    const rowHeight = Math.max(
      EXPORT_MIN_ROW_HEIGHT,
      lineCount * EXPORT_LINE_HEIGHT + 40
    );

    return {
      filenameLines,
      noteLines,
      rowHeight
    };

  });


  // Calculate total image height

  const totalHeight = rows.reduce(
    (sum, row) => sum + row.rowHeight,
    0
  );

  const imageHeight = Math.max(
    300,
    totalHeight + EXPORT_PADDING * 2
  );


  // High resolution canvas

  canvas.width = EXPORT_WIDTH * EXPORT_SCALE;
  canvas.height = imageHeight * EXPORT_SCALE;

  ctx.scale(EXPORT_SCALE, EXPORT_SCALE);


  // White background

  ctx.fillStyle = "#ffffff";

  ctx.fillRect(
    0,
    0,
    EXPORT_WIDTH,
    imageHeight
  );


  // Text styling

  ctx.font = `${EXPORT_FONT_SIZE}px Arial`;
  ctx.fillStyle = "#111111";
  ctx.textBaseline = "top";

  ctx.strokeStyle = "#555555";
  ctx.lineWidth = 1;


  // Draw filename and notes

  let y = EXPORT_PADDING;

  rows.forEach((row, index) => {

    // Filename on the left

    row.filenameLines.forEach((line, i) => {

      ctx.fillText(
        line,
        EXPORT_PADDING,
        y + 15 + i * EXPORT_LINE_HEIGHT
      );

    });


    // Notes on the right

    row.noteLines.forEach((line, i) => {

      ctx.fillText(
        line,
        EXPORT_PADDING + filenameWidth,
        y + 15 + i * EXPORT_LINE_HEIGHT
      );

    });


    // Move to next row

    y += row.rowHeight;


    // Draw divider except for the last row

    if (index < rows.length - 1) {

      ctx.beginPath();

      ctx.moveTo(
        EXPORT_PADDING,
        y
      );

      ctx.lineTo(
        EXPORT_WIDTH - EXPORT_PADDING,
        y
      );

      ctx.stroke();

    }

  });

  return canvas;
}


// =========================
// DOWNLOAD SINGLE PNG
// =========================

function downloadNotePNG(tagValue) {

  const canvas = createNotePNG(tagValue);

  const tags = getAllTags();

  const label = tagValue === null
    ? "All"
    : tags.get(tagValue) || tagValue;


  // Use tag name as filename

  const safeName = label.replace(
    /[<>:"/\\|?*]/g,
    "-"
  );


  canvas.toBlob(blob => {

    if (!blob) {
      console.error("PNG export failed.");
      return;
    }

    const url = URL.createObjectURL(blob);

    const link = document.createElement("a");

    link.href = url;
    link.download = `${safeName}.png`;

    document.body.appendChild(link);

    link.click();
    link.remove();

    setTimeout(() => {
      URL.revokeObjectURL(url);
    }, 3000);

  }, "image/png");

}


// =========================
// DOWNLOAD ALL TAGS
// =========================

document.getElementById("download-notes").onclick = () => {

  if (!clips.length) return;

  const tags = getAllTags();


  // If there are no tags, export all videos

  if (tags.size === 0) {

    downloadNotePNG(null);

    return;

  }


  // Download each tag as a separate PNG

  Array.from(tags.keys()).forEach((tagValue, index) => {

    setTimeout(() => {

      downloadNotePNG(tagValue);

    }, index * 500);

  });

};


// =========================
// DOWNLOAD CURRENT PREVIEW
// =========================

document.getElementById("download-this-note").onclick = () => {

  if (!getClipsByTag(previewTag).length) return;

  downloadNotePNG(previewTag);

};


// =========================
// INITIAL SETTINGS
// =========================

setSpeed(1);
updateOrganizer();
