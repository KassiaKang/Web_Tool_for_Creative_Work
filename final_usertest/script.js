const upload = document.getElementById("video-upload");
const container = document.getElementById("video-container");
const tagTabs = document.getElementById("tag-tabs");
const fileList = document.getElementById("file-list");

const selectAll = document.getElementById("select-all");
const deleteSelected = document.getElementById("delete-selected");
const tagSelected = document.getElementById("tag-selected");
const batchTagInput = document.getElementById("batch-tag-input");
const selectionCount = document.getElementById("selection-count");

const dialog = document.getElementById("preview-dialog");
const previewContent = document.getElementById("preview-content");
const previewFolders = document.getElementById("preview-folders");

let previewSpeed = 1;
let activeTag = null;
let previewPanel = "project";
let previewBin = null;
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
  tagSelected.disabled = selectedClips.size === 0;

  selectionCount.textContent = selectedClips.size
    ? `${selectedClips.size} selected`
    : "";

  if (!selectedClips.size) {
    batchTagInput.hidden = true;
  }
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
// ADD TAG TO SELECTED VIDEOS
// =========================

tagSelected.onclick = () => {
  batchTagInput.hidden = false;
  batchTagInput.value = "";
  batchTagInput.focus();
};

batchTagInput.addEventListener("keydown", event => {
  if (event.isComposing) return;

  if (event.key === "Enter") {
    event.preventDefault();

    const name = batchTagInput.value.trim();

    if (name) {
      clips.forEach(clip => {
        if (!selectedClips.has(clip.id)) return;

        const duplicate = clip.tags.some(tag => {
          return key(tag) === key(name);
        });

        if (!duplicate) {
          clip.tags.push(name);
          renderTags(clip);
        }
      });
    }

    batchTagInput.hidden = true;
    updateOrganizer();
    tagSelected.focus();
  }

  else if (event.key === "Escape") {
    event.stopPropagation();

    batchTagInput.hidden = true;
    tagSelected.focus();
  }
});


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
    note.placeholder = "add note (marker)";
    note.value = clip.note;

    note.setAttribute(
      "aria-label",
      `Marker for ${clip.name}`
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

  if (/^[1-6]$/.test(event.key)) {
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
// PREMIERE EXPORT (FCP7 XML)
// =========================

const XML_TIMEBASE = 30;
// Escape text for XML

function xml(text) {
  return String(text)
    .replace(/&/g, "&amp;")
    .replace(/</g, "&lt;")
    .replace(/>/g, "&gt;")
    .replace(/"/g, "&quot;")
    .replace(/'/g, "&apos;");
}


// Read duration, size and a thumbnail of a video (cached)

function readVideoInfo(clip) {

  if (clip.info) {
    return Promise.resolve(clip.info);
  }

  return new Promise(resolve => {

    const probe = document.createElement("video");

    const fallback = {
      seconds: 0,
      width: 1920,
      height: 1080,
      thumb: ""
    };

    const done = info => {
      clearTimeout(timer);
      probe.removeAttribute("src");
      probe.load();

      if (info.seconds) {
        clip.info = info;
      }

      resolve(info);
    };

    const timer = setTimeout(() => done(fallback), 5000);

    probe.preload = "auto";
    probe.muted = true;

    probe.onloadedmetadata = () => {
      probe.currentTime = Math.min(0.5, (probe.duration || 1) / 2);
    };

    // Grab a frame once the seek finishes

    probe.onseeked = () => {
      let thumb = "";

      try {
        const canvas = document.createElement("canvas");

        canvas.width = 240;
        canvas.height = Math.round(
          240 * (probe.videoHeight || 9) / (probe.videoWidth || 16)
        );

        canvas
          .getContext("2d")
          .drawImage(probe, 0, 0, canvas.width, canvas.height);

        thumb = canvas.toDataURL("image/jpeg", 0.7);
      } catch (error) {}

      done({
        seconds: probe.duration || 0,
        width: probe.videoWidth || 1920,
        height: probe.videoHeight || 1080,
        thumb
      });
    };

    probe.onerror = () => done(fallback);

    probe.src = clip.url;
  });
}


// Turn folder + filename into a Premiere file URL

function toPathUrl(folder, filename) {

  let path = folder
    .trim()
    .replace(/^["']|["']$/g, "")
    .replace(/\\/g, "/")
    .replace(/\/+$/, "");

  path = path ? `${path}/${filename}` : filename;

  const encoded = path
    .split("/")
    .map(part => encodeURIComponent(part))
    .join("/");

  return "file://localhost" +
    (encoded.startsWith("/") ? "" : "/") +
    encoded;
}


// Clip name shown in Premiere: tag_originalname

function premiereName(clip) {

  const base = clip.name.replace(/\.[^.]+$/, "");

  if (!clip.tags.length) {
    return base;
  }

  return `${clip.tags.join("-")}_${base}`;
}


// Note as a clip marker (shows in Source Monitor + Markers panel)

function markerXML(clip, lastFrame) {

  const note = (clip.note || "").trim();

  if (!note) return "";

  // Short marker name: first line, max 40 characters

  const firstLine = note.split("\n")[0];

  const name = firstLine.length > 40
    ? firstLine.slice(0, 40) + "..."
    : firstLine;

  return `
        <marker>
          <name>${xml(name)}</name>
          <comment>${xml(note)}</comment>
          <in>0</in>
          <out>${lastFrame}</out>
        </marker>`;
}


// Build one master clip

function clipXML(clip, info, index, folder, copy, fullFile) {

  const n = index + 1;
  const m = `${n}-${copy}`;
  const name = xml(premiereName(clip));
  const note = xml(clip.note || "");

  const duration = Math.max(
    1,
    Math.round(info.seconds * XML_TIMEBASE)
  );

  const rate = `<rate><timebase>${XML_TIMEBASE}</timebase><ntsc>FALSE</ntsc></rate>`;

  // Full file info the first time, a reference after that

  const fileXML = fullFile ? `<file id="file-${n}">
                  <name>${xml(clip.name)}</name>
                  <pathurl>${xml(toPathUrl(folder, clip.name))}</pathurl>
                  ${rate}
                  <duration>${duration}</duration>
                  <media>
                    <video>
                      <samplecharacteristics>
                        ${rate}
                        <width>${info.width}</width>
                        <height>${info.height}</height>
                      </samplecharacteristics>
                    </video>
                    <audio>
                      <samplecharacteristics>
                        <depth>16</depth>
                        <samplerate>48000</samplerate>
                      </samplecharacteristics>
                      <channelcount>2</channelcount>
                    </audio>
                  </media>
                </file>` : `<file id="file-${n}"/>`;

  return `
      <clip id="masterclip-${m}" explodedTracks="true">
        <masterclipid>masterclip-${m}</masterclipid>
        <ismasterclip>TRUE</ismasterclip>
        <duration>${duration}</duration>
        ${rate}
        <name>${name}</name>
        <media>
          <video>
            <track>
              <clipitem id="clipitem-${m}-v">
                <masterclipid>masterclip-${m}</masterclipid>
                <name>${name}</name>
                ${rate}
                <alphatype>none</alphatype>
                ${fileXML}
              </clipitem>
            </track>
          </video>
          <audio>
            <track>
              <clipitem id="clipitem-${m}-a">
                <masterclipid>masterclip-${m}</masterclipid>
                <name>${name}</name>
                ${rate}
                <file id="file-${n}"/>
                <sourcetrack>
                  <mediatype>audio</mediatype>
                  <trackindex>1</trackindex>
                </sourcetrack>
              </clipitem>
            </track>
          </audio>
        </media>
        <logginginfo>
          <description>${note}</description>
          <scene></scene>
          <shottake></shottake>
          <lognote>${note}</lognote>
          <good></good>
        </logginginfo>
        <comments>
          <mastercomment1>${xml(clip.tags.join(", "))}</mastercomment1>
        </comments>${markerXML(clip, duration - 1)}
      </clip>`;
}


// Group clips into bins: a clip goes into the bin of every tag it has

function getBins() {

  const bins = new Map();

  clips.forEach(clip => {
    const names = clip.tags.length ? clip.tags : ["untagged"];

    names.forEach(binName => {
      const binKey = key(binName);

      if (!bins.has(binKey)) {
        bins.set(binKey, { key: binKey, name: binName, clips: [] });
      }

      bins.get(binKey).clips.push(clip);
    });
  });

  return [...bins.values()];
}


// Build the whole XML

async function buildPremiereXML() {

  const folder = "";

  await Promise.all(clips.map(readVideoInfo));

  const written = new Map();

  const binXML = getBins().map(bin => {

    const items = bin.clips.map(clip => {
      const info = clip.info || { seconds: 0, width: 1920, height: 1080 };

      // Same video in several bins: count copies, describe the file once

      const copy = (written.get(clip.id) || 0) + 1;

      written.set(clip.id, copy);

      return clipXML(
        clip,
        info,
        clips.indexOf(clip),
        folder,
        copy,
        copy === 1
      );
    }).join("");

    return `
    <bin>
      <name>${xml(bin.name)}</name>
      <children>${items}
      </children>
    </bin>`;
  }).join("");

  return `<?xml version="1.0" encoding="UTF-8"?>
<!DOCTYPE xmeml>
<xmeml version="4">
  <project>
    <name>Pre.cut</name>
    <children>${binXML}
    </children>
  </project>
</xmeml>
`;
}


// Save the XML: let the user choose where (Chrome / Edge),
// otherwise fall back to a normal download

async function exportXML(button) {

  if (!clips.length) return;

  let handle = null;

  // Open the save window first (it must follow the click right away)

  if (window.showSaveFilePicker) {
    try {
      handle = await window.showSaveFilePicker({
        suggestedName: "precut_premiere.xml",
        types: [{
          description: "Premiere Pro XML",
          accept: { "application/xml": [".xml"] }
        }]
      });
    } catch (error) {
      if (error.name === "AbortError") return;
      handle = null;
    }
  }

  const label = button.textContent;

  button.disabled = true;
  button.textContent = "Exporting...";

  try {
    const text = await buildPremiereXML();

    if (handle) {
      const writable = await handle.createWritable();

      await writable.write(text);
      await writable.close();

    } else {
      const blob = new Blob([text], { type: "application/xml" });
      const url = URL.createObjectURL(blob);
      const link = document.createElement("a");

      link.href = url;
      link.download = "precut_premiere.xml";

      document.body.appendChild(link);
      link.click();
      link.remove();

      setTimeout(() => URL.revokeObjectURL(url), 3000);
    }

  } catch (error) {
    console.error("Export failed:", error);
    alert("Export failed. Please try again.");

  } finally {
    button.disabled = false;
    button.textContent = label;
  }
}

const exportPremiere = document.getElementById("export-premiere");
const exportFromPreview = document.getElementById("export-from-preview");

exportPremiere.onclick = () => exportXML(exportPremiere);
exportFromPreview.onclick = () => exportXML(exportFromPreview);


// =========================
// PREMIERE PREVIEW
// =========================

// Premiere-style duration, e.g. 9:18 (seconds:frames)

function formatDuration(seconds) {

  const totalFrames = Math.round(seconds * XML_TIMEBASE);
  const frames = totalFrames % XML_TIMEBASE;
  const totalSeconds = Math.floor(totalFrames / XML_TIMEBASE);
  const secs = totalSeconds % 60;
  const mins = Math.floor(totalSeconds / 60);

  const ff = String(frames).padStart(2, "0");

  return mins
    ? `${mins}:${String(secs).padStart(2, "0")}:${ff}`
    : `${secs}:${ff}`;
}


// Full timecode, e.g. 00:00:09:18

function formatTimecode(totalFrames) {

  const frames = totalFrames % XML_TIMEBASE;
  const totalSeconds = Math.floor(totalFrames / XML_TIMEBASE);

  return [
    Math.floor(totalSeconds / 3600),
    Math.floor(totalSeconds / 60) % 60,
    totalSeconds % 60,
    frames
  ].map(n => String(n).padStart(2, "0")).join(":");
}


// Last frame of a clip (marker Out point)

function lastFrame(clip) {

  const seconds = clip.info ? clip.info.seconds : 0;

  return Math.max(0, Math.round(seconds * XML_TIMEBASE) - 1);
}


// Thumbnail element

function thumbnail(clip, className) {

  const box = make("div", className);

  if (clip.info && clip.info.thumb) {
    const img = make("img");

    img.src = clip.info.thumb;
    img.alt = "";

    box.append(img);
  }

  return box;
}


// Folder (bin) buttons, shared by Project and Markers

function renderPreviewFolders(bins) {

  previewFolders.replaceChildren();

  bins.forEach(bin => {

    const folder = make("button", "preview-folder");

    folder.innerHTML = `
      <svg viewBox="0 0 90 70" aria-hidden="true">
        <rect x="3" y="5" width="34" height="35" rx="8"/>
        <rect x="3" y="15" width="84" height="52" rx="8"/>
      </svg>
    `;

    folder.append(make("span", "folder-name", bin.name));

    const active = bin.key === previewBin;

    folder.classList.toggle("active", active);
    folder.setAttribute("aria-pressed", active);

    folder.onclick = () => {
      previewBin = bin.key;
      renderPreview();
    };

    previewFolders.append(folder);
  });
}


// Project panel: clip grid of the selected bin

function renderProjectPanel(bin) {

  const grid = make("div", "bin-grid");

  bin.clips.forEach(clip => {
    const card = make("div", "bin-clip");
    const meta = make("div", "bin-clip-meta");

    meta.append(
      make("span", "bin-clip-name", premiereName(clip)),
      make(
        "span",
        "bin-clip-duration",
        clip.info ? formatDuration(clip.info.seconds) : ""
      )
    );

    card.append(thumbnail(clip, "bin-clip-thumb"), meta);
    grid.append(card);
  });

  previewContent.append(grid);
}


// Markers panel: markers of the selected bin

function renderMarkersPanel(bin) {

  const withMarkers = bin.clips.filter(clip => {
    return (clip.note || "").trim();
  });

  if (!withMarkers.length) {
    previewContent.append(
      make("p", "empty", "No markers in this folder yet.")
    );
    return;
  }

  withMarkers.forEach(clip => {

    const note = clip.note.trim();

    const row = make("div", "marker-row");
    const body = make("div", "marker-body");
    const fields = make("div", "marker-fields");

    [
      ["Clip", premiereName(clip), "marker-clip"],
      ["In", "00:00:00:00", "marker-time"],
      ["Out", formatTimecode(lastFrame(clip)), "marker-time"]
    ].forEach(([label, value, className]) => {
      fields.append(
        make("span", "marker-label", `${label}:`),
        make("span", className, value)
      );
    });

    body.append(fields, make("div", "marker-comment", note));
    row.append(thumbnail(clip, "marker-thumb"), body);

    previewContent.append(row);
  });
}


// Draw the current preview panel

function renderPreview() {

  previewContent.replaceChildren();

  document.querySelectorAll(".panel-tab").forEach(tab => {
    const active = tab.dataset.panel === previewPanel;

    tab.classList.toggle("active", active);
    tab.setAttribute("aria-pressed", active);
  });

  const bins = getBins();

  if (!bins.some(bin => bin.key === previewBin)) {
    previewBin = bins.length ? bins[0].key : null;
  }

  renderPreviewFolders(bins);

  const bin = bins.find(item => item.key === previewBin);

  if (!bin) {
    previewContent.append(
      make("p", "empty", "Upload videos to see them here.")
    );
    return;
  }

  if (previewPanel === "project") {
    renderProjectPanel(bin);
  } else {
    renderMarkersPanel(bin);
  }
}
document.querySelectorAll(".panel-tab").forEach(tab => {
  tab.onclick = () => {
    previewPanel = tab.dataset.panel;
    renderPreview();
  };
});


// Open preview

document.getElementById("preview-button").onclick = async () => {

  // Start on the bin of the tag selected on the right

  previewBin = activeTag;
  previewPanel = "project";

  clips.forEach(clip => clip.video.pause());

  renderPreview();
  dialog.showModal();

  // Load thumbnails and durations, then redraw

  if (clips.some(clip => !clip.info)) {
    await Promise.all(clips.map(readVideoInfo));

    if (dialog.open) {
      renderPreview();
    }
  }
};


// Close preview

document.getElementById("close-preview").onclick = () => {
  dialog.close();
};


// =========================
// INFO MARK (?)
// =========================

document.querySelectorAll(".info-wrap").forEach(wrap => {

  const button = wrap.querySelector(".info-button");

  button.onclick = event => {
    event.stopPropagation();

    const open = wrap.classList.toggle("open");

    button.setAttribute("aria-expanded", open);
  };
});


// Close info notes when clicking elsewhere or pressing Escape

function closeInfoNotes() {
  document.querySelectorAll(".info-wrap.open").forEach(wrap => {
    wrap.classList.remove("open");
    wrap.querySelector(".info-button")
      .setAttribute("aria-expanded", "false");
  });
}

document.addEventListener("click", event => {
  if (!event.target.closest(".info-wrap")) {
    closeInfoNotes();
  }
});

document.addEventListener("keydown", event => {
  if (event.key === "Escape") {
    closeInfoNotes();
  }
});


// =========================
// INITIAL SETTINGS
// =========================

setSpeed(1);
updateOrganizer();
