/*! phs-figure.js -- Panhispanic Studies
 * Copyright (c) 2026 Felix Tacke
 * SPDX-License-Identifier: MIT
 *
 * Permission is hereby granted, free of charge, to any person obtaining a copy
 * of this software and associated documentation files (the "Software"), to deal
 * in the Software without restriction, including without limitation the rights
 * to use, copy, modify, merge, publish, distribute, sublicense, and/or sell
 * copies of the Software, and to permit persons to whom the Software is
 * furnished to do so, subject to the following conditions:
 *
 * The above copyright notice and this permission notice shall be included in all
 * copies or substantial portions of the Software.
 *
 * THE SOFTWARE IS PROVIDED "AS IS", WITHOUT WARRANTY OF ANY KIND, EXPRESS OR
 * IMPLIED, INCLUDING BUT NOT LIMITED TO THE WARRANTIES OF MERCHANTABILITY,
 * FITNESS FOR A PARTICULAR PURPOSE AND NONINFRINGEMENT. IN NO EVENT SHALL THE
 * AUTHORS OR COPYRIGHT HOLDERS BE LIABLE FOR ANY CLAIM, DAMAGES OR OTHER
 * LIABILITY, WHETHER IN AN ACTION OF CONTRACT, TORT OR OTHERWISE, ARISING FROM,
 * OUT OF OR IN CONNECTION WITH THE SOFTWARE OR THE USE OR OTHER DEALINGS IN THE
 * SOFTWARE.
 */
/*
 * phs-figure.js -- loader of phs-figure/v1 documents (Research Notes, PHS-D028).
 *
 * The document is produced by R (phs_figure_document): one Vega-Lite specification per view, legend, controls,
 * colour tokens. The loader computes no statistics. It draws the selected view, resolves "token:<name>" colours
 * against the theme of the page and "geo:<id>" references against the shared geometry, and keeps the static
 * fallback in place until a view has been drawn. A document with "selects" draws one panel per select, each with
 * the precomputed rows of the chosen entry. "modes" (a view switch) names which of these panels a view shows and how
 * their selects are labelled; the choice made in one view is kept in the other. A specification of kind "panels" (two
 * aligned charts) gets its widths here from the available width.
 *
 * Interaction (docs/methodology/WEB_VISUALISATION.md): the selection lives in two Vega signals that are added to the
 * compiled specification, "phs_pick" (tap or click) and "phs_hover" (mouse or pen only). Marks with a tooltip react
 * to them; one card inside the figure shows their content. There is no other tooltip and no other state.
 *
 * Classic script without dependencies of its own; needs vega, vega-lite and vega-embed (self-hosted).
 *   <script src="vega.min.js"></script><script src="vega-lite.min.js"></script><script src="vega-embed.min.js"></script>
 *   <script src="phs-figure.js"></script><script>PhsFigure.auto();</script>
 * or, from a bundler: import "./phs-figure.js"; globalThis.PhsFigure.hydrate(element, doc, vegaEmbed);
 * PhsFigure.destroy(element) removes the views, listeners and observers of a figure.
 */
(function (global) {
  "use strict";

  var SHAPES = {
    square: '<rect x="1" y="1" width="10" height="10"/>',
    circle: '<circle cx="6" cy="6" r="5"/>',
    "triangle-up": '<path d="M6 1 L11.2 10.5 H0.8 Z"/>',
    diamond: '<path d="M6 0.5 L11.5 6 L6 11.5 L0.5 6 Z"/>',
    cross: '<path d="M4 1h4v3h3v4H8v3H4V8H1V4h3z"/>'
  };
  /* raised with every change of behaviour; the research note package states it with the digests of these files */
  var VERSION = "2.0.2";
  /* the licence notice also as a value: minifiers drop comments, and the notice has to stay in every copy */
  var LICENCE = [
    'Copyright (c) 2026 Felix Tacke',
    'SPDX-License-Identifier: MIT',
    '',
    'Permission is hereby granted, free of charge, to any person obtaining a copy',
    'of this software and associated documentation files (the "Software"), to deal',
    'in the Software without restriction, including without limitation the rights',
    'to use, copy, modify, merge, publish, distribute, sublicense, and/or sell',
    'copies of the Software, and to permit persons to whom the Software is',
    'furnished to do so, subject to the following conditions:',
    '',
    'The above copyright notice and this permission notice shall be included in all',
    'copies or substantial portions of the Software.',
    '',
    'THE SOFTWARE IS PROVIDED "AS IS", WITHOUT WARRANTY OF ANY KIND, EXPRESS OR',
    'IMPLIED, INCLUDING BUT NOT LIMITED TO THE WARRANTIES OF MERCHANTABILITY,',
    'FITNESS FOR A PARTICULAR PURPOSE AND NONINFRINGEMENT. IN NO EVENT SHALL THE',
    'AUTHORS OR COPYRIGHT HOLDERS BE LIABLE FOR ANY CLAIM, DAMAGES OR OTHER',
    'LIABILITY, WHETHER IN AN ACTION OF CONTRACT, TORT OR OTHERWISE, ARISING FROM,',
    'OUT OF OR IN CONNECTION WITH THE SOFTWARE OR THE USE OR OTHER DEALINGS IN THE',
    'SOFTWARE.'
  ].join("\n");
  /* how far, in pixels, the invisible hit area of a mark reaches beyond its visible shape */
  var HIT_REACH = 7;
  /* outline of the selected element: a country is drawn with a finer line, so that coasts and island groups do not
     fill up; both widths are used by no other mark */
  var PICK_WIDTH = 1.75;
  var PICK_WIDTH_AREA = 1.1;
  var counter = 0;

  /* axis numbers as the figure labels write them; the document names the marks R used */
  function numberLocale(numbers) {
    var n = numbers || { decimal: ".", thousands: "\u202f", percent: "\u202f%" };
    return { decimal: n.decimal, thousands: n.thousands, grouping: [3], currency: ["", ""], percent: n.percent };
  }

  function themeMode(el) {
    var host = el.closest("[data-theme]") || document.documentElement;
    var set = host.getAttribute("data-theme");
    if (set === "dark" || set === "light") return set;
    return global.matchMedia && global.matchMedia("(prefers-color-scheme: dark)").matches ? "dark" : "light";
  }

  /* colour tokens of the mode, overridden by the CSS variables of the page where it defines them */
  function themeTokens(doc, el) {
    var mode = themeMode(el);
    var t = Object.assign({}, doc.tokens[mode]);
    var style = global.getComputedStyle(el);
    var vars = doc.tokens.css_variables || {};
    Object.keys(vars).forEach(function (key) {
      var value = style.getPropertyValue(vars[key]).trim();
      if (value) t[key] = value;
    });
    t.mode = mode;
    return t;
  }

  function lookup(path, t) {
    return path.split(".").reduce(function (node, key) { return node == null ? node : node[key]; }, t);
  }

  /* a fresh copy of a specification with tokens and geometry references resolved */
  function resolve(node, t, geometry) {
    if (typeof node === "string") {
      if (node.indexOf("token:") === 0) return lookup(node.slice(6), t);
      if (node.indexOf("geo:") === 0) return geometry[node.slice(4)];
      return node;
    }
    if (Array.isArray(node)) return node.map(function (x) { return resolve(x, t, geometry); });
    if (node && typeof node === "object") {
      var out = {};
      Object.keys(node).forEach(function (k) { out[k] = resolve(node[k], t, geometry); });
      return out;
    }
    return node;
  }

  function vegaConfig(doc, t) {
    var s = doc.tokens.sizes;
    var font = doc.tokens.font;
    return {
      background: null,
      font: font,
      view: { stroke: null },
      axis: {
        labelColor: t.muted, titleColor: t.muted, titleFontWeight: "normal", labelFont: font, titleFont: font,
        labelFontSize: s.axis, titleFontSize: s.axis, gridColor: t.grid, domainColor: t.rule_strong, tickColor: t.rule_strong
      },
      axisBand: { labelColor: t.text2, labelFontSize: s.label, grid: false },
      text: { font: font, fontSize: s.label }
    };
  }

  /* every tooltip field of a specification, once */
  function tooltipFields(spec) {
    var seen = {};
    var out = [];
    (spec.layer || [spec]).forEach(function (layer) {
      var tt = layer.encoding && layer.encoding.tooltip;
      (tt || []).forEach(function (f) {
        if (!seen[f.field]) { seen[f.field] = true; out.push(f); }
      });
    });
    return out;
  }

  /* the expression that reads a field ("properties.name") of a datum, also where a level is missing */
  function accessor(path) {
    return path.split(".").reduce(function (expr, key, i) {
      return (i ? "(" + expr + " || {})" : expr) + "[" + JSON.stringify(key) + "]";
    }, "datum");
  }

  /* the marks of a compiled specification that carry a tooltip are the data elements: they are the ones to select */
  function hasTooltip(mark) {
    var tip = mark.encode && mark.encode.update && mark.encode.update.tooltip;
    return !!tip && !(Object.prototype.hasOwnProperty.call(tip, "value") && tip.value == null);
  }

  function carriesData(mark) {
    return mark.type !== "text" && hasTooltip(mark);
  }

  /* an invisible copy of a mark with a wider outline: a finger finds small shapes. All copies of a group lie below
     all visible marks of its data, so that the shape under the finger always wins over the reach of a neighbour. */
  function hitArea(mark) {
    var hit = JSON.parse(JSON.stringify(mark));
    hit.name = (mark.name || "mark") + "_hit";
    hit.aria = false;
    Object.assign(hit.encode.update, {
      opacity: { value: 0 }, stroke: { value: "transparent" }, strokeWidth: { value: 2 * HIT_REACH }, cursor: { value: "pointer" }
    });
    delete hit.encode.update.description;
    return hit;
  }

  /* the outline of the selected element: a further copy above the data, visible while its element is selected. The
     data marks themselves never change or move, so that the browser keeps track of what is under a resting pointer. */
  function outlineOf(mark, picked, colour) {
    var line = JSON.parse(JSON.stringify(mark));
    line.name = (mark.name || "mark") + "_outline";
    line.aria = false;
    line.interactive = false;
    Object.assign(line.encode.update, {
      opacity: [{ test: picked, value: 1 }, { value: 0 }], fill: { value: "transparent" }, fillOpacity: { value: 1 },
      strokeOpacity: { value: 1 }, stroke: { value: colour }, strokeDash: { value: [] }, strokeJoin: { value: "round" },
      strokeWidth: { value: mark.style && mark.style.indexOf("geoshape") !== -1 ? PICK_WIDTH_AREA : PICK_WIDTH }
    });
    delete line.encode.update.description;
    return line;
  }

  /* add the selection to a compiled Vega specification (vega-embed "patch"). `fields` are the tooltip fields of the
     figure: what identifies a data element, also where it is drawn twice (an inset, a callout). */
  function addInteraction(spec, fields, outline, hovers) {
    var key = "join([" + fields.map(function (f) { return accessor(f.field); }).join(", ") + "], '|')";
    var onData = "item() && item().tooltip";
    var chosen = "{key: " + key + ", tip: item().tooltip, x: event.pageX, y: event.pageY}";
    var picked = "phs_pick && phs_pick.key === " + key;
    var described = "slice(join([" + fields.map(function (f) {
      var value = accessor(f.field);
      return "isValid(" + value + ") && " + value + " !== '' ? " + JSON.stringify("; " + f.title + ": ") + " + " + value + " : ''";
    }).join(", ") + "], ''), 2)";

    spec.signals = (spec.signals || []).concat([
      /* a tap or click selects an element, the same again or anything without data releases it */
      { name: "phs_pick", value: null, on: [{ events: "click",
        update: onData + " && !(" + picked + ") ? " + chosen + " : null" }] },
      /* hover is for pointers that can rest without touching: never for a finger, and not at all where no pointer of
         the device can hover (there some engines still report a mouse after a scroll or redraw) */
      { name: "phs_hover", value: null, on: [
        { events: "pointerover", update: (hovers ? "event.pointerType !== 'touch' && " : "false && ") + onData + " ? " + chosen + " : null" },
        { events: "pointerout", update: "null" }] }
    ]);

    (function walk(group) {
      if (!group.marks) return;
      group.marks.forEach(walk);
      /* a line or label without values catches no pointer: the data under it stays reachable */
      group.marks.forEach(function (mark) { if (mark.type !== "group" && !hasTooltip(mark)) mark.interactive = false; });
      var data = group.marks.filter(carriesData);
      if (!data.length) return;
      var hits = data.map(hitArea);
      var outlines = data.map(function (mark) { return outlineOf(mark, picked, outline); });
      data.forEach(function (mark) { mark.encode.update.description = { signal: described }; });
      var after = group.marks.indexOf(data[data.length - 1]) + 1;
      group.marks.splice.apply(group.marks, [after, 0].concat(outlines));
      var at = group.marks.indexOf(data[0]);
      group.marks.splice.apply(group.marks, [at, 0].concat(hits));
    })(spec);
    return spec;
  }

  /* two aligned charts side by side: a fixed label column, the rest divided by the weights of the document. On a
     narrow screen the labels are the short ones the document names. */
  function fitPanels(spec, box) {
    var meta = spec.usermeta;
    var narrow = box < 460;
    var label = narrow ? 40 : meta.label_px;
    var gap = narrow ? 22 : meta.gap_px;
    var free = Math.max(160, box - label - gap - 14);
    spec.spacing = gap;
    spec.hconcat.forEach(function (chart, i) {
      chart.width = Math.floor(free * meta.weights[i]);
      chart.layer.forEach(function (layer) {
        var axis = layer.encoding.y.axis;
        if (i === 0 && axis) {
          axis.minExtent = axis.maxExtent = label - 4;
          axis.labelLimit = label - 6;
          if (narrow && meta.short_labels) axis.labelExpr = JSON.stringify(meta.short_labels) + "[datum.label] || datum.label";
        }
      });
    });
  }

  function element(tag, cls, text) {
    var e = document.createElement(tag);
    if (cls) e.className = cls;
    if (text != null) e.textContent = text;
    return e;
  }

  function swatch(key, t) {
    var fill = resolve(key.fill, t, {});
    var stroke = key.stroke ? resolve(key.stroke, t, {}) : "none";
    var span = element("span", "phs-swatch");
    span.innerHTML = '<svg viewBox="0 0 12 12" width="12" height="12" aria-hidden="true">' + (SHAPES[key.shape] || SHAPES.square) + "</svg>";
    var mark = span.firstChild.firstChild;
    mark.setAttribute("fill", fill);
    mark.setAttribute("stroke", stroke);
    if (key.dash) mark.setAttribute("stroke-dasharray", "2 1.5");
    return span;
  }

  function drawLegend(box, legend, t, mapWidth) {
    box.textContent = "";
    if (!legend) return;
    if (legend.title) box.appendChild(element("p", "phs-legend-title", legend.title));
    if (legend.gradient) {
      var g = element("div", "phs-gradient");
      var bar = element("div", "phs-gradient-bar");
      bar.style.background = "linear-gradient(to right in lab, " + resolve(legend.gradient.ramp, t, {}).join(", ") + ")";
      if (!bar.style.background) bar.style.background = "linear-gradient(to right, " + resolve(legend.gradient.ramp, t, {}).join(", ") + ")";
      var ticks = element("div", "phs-gradient-ticks");
      legend.gradient.ticks.forEach(function (v) { ticks.appendChild(element("span", "", v)); });
      g.appendChild(bar);
      g.appendChild(ticks);
      box.appendChild(g);
    }
    if (legend.symbols && mapWidth) {
      var sizes = element("ul", "phs-sizes");
      legend.symbols.forEach(function (ref) {
        var li = element("li");
        var circle = element("span", "phs-size");
        var d = Math.max(4, ref.diameter_fraction * mapWidth);
        circle.style.width = circle.style.height = d + "px";
        li.appendChild(circle);
        li.appendChild(element("span", "", ref.label));
        sizes.appendChild(li);
      });
      box.appendChild(sizes);
    }
    if (legend.keys) {
      var keys = element("ul", "phs-keys");
      legend.keys.forEach(function (key) {
        var li = element("li");
        li.appendChild(swatch(key, t));
        li.appendChild(element("span", "", key.label));
        keys.appendChild(li);
      });
      box.appendChild(keys);
    }
  }

  function hydrate(root, doc, embed) {
    embed = embed || global.vegaEmbed;
    if (!embed) return Promise.reject(new Error("vega-embed is not loaded"));
    destroy(root);
    var plate = root.querySelector(".plate") || root;
    var part = function (cls, tag) {
      var e = root.querySelector("." + cls);
      if (!e) { e = element(tag || "div", cls); plate.appendChild(e); }
      return e;
    };
    var controls = part("phs-controls");
    var viewBox = part("phs-view");
    var legendBox = part("phs-legend");
    var readout = part("phs-readout", "p");
    var key = doc.default;
    var current = null;
    var sequence = 0;
    var width = 0;
    var id = "phs" + (++counter);
    var panels = null;
    var mode = doc.modes ? doc.modes.default : null;
    var dead = false;
    /* whether any pointer of the device can hover: a mouse or trackpad, also beside a touch screen */
    var hovering = global.matchMedia ? global.matchMedia("(any-hover: hover)") : null;

    readout.setAttribute("aria-live", "polite");

    /* the views on screen; the selection is read from their signals and nowhere else */
    function views() {
      var drawn = panels ? panels.filter(function (panel) { return !panel.box.hidden; }).map(function (panel) { return panel.result; }) : [current];
      return drawn.filter(Boolean).map(function (result) { return result.view; });
    }

    function signalled(name) {
      return views().reduce(function (found, view) { return found || view.signal(name); }, null);
    }

    function release(except) {
      views().forEach(function (view) {
        if (view !== except && view.signal("phs_pick")) view.signal("phs_pick", null).runAsync();
      });
    }

    /* the card beside the selected or hovered element, inside the figure: it moves with the page and ends with it */
    function showCard() {
      var pick = signalled("phs_pick");
      var hover = signalled("phs_hover");
      var shown = hover && (!pick || hover.key !== pick.key) ? hover : pick;
      readout.textContent = "";
      if (!shown) return;
      Object.keys(shown.tip).forEach(function (title) {
        var value = shown.tip[title];
        if (value == null || value === "") return;
        var row = element("span", readout.firstChild ? "phs-card-row" : "phs-card-title");
        if (readout.firstChild) row.appendChild(element("span", "phs-card-label", title + " "));
        row.appendChild(element("span", "phs-card-value", String(value)));
        readout.appendChild(row);
      });
      if (shown === pick) {
        var close = element("button", "phs-card-close", "\u00d7");
        close.type = "button";
        close.setAttribute("aria-label", "Close");
        close.addEventListener("click", function () { release(); });
        readout.appendChild(close);
      }
      place(shown.x, shown.y);
    }

    /* above the point, else below it, and always on the part of the screen the reader sees (which a pinch zoom makes
       smaller than the window); never beside the figure. Above the figure it may stand: nothing clips it there. */
    function place(pageX, pageY) {
      readout.style.left = "0px";
      readout.style.top = "0px";
      var frame = plate.getBoundingClientRect();
      var seen = global.visualViewport;
      var first = seen ? seen.offsetTop : 0;
      var last = first + (seen ? seen.height : global.innerHeight);
      var x = pageX - (frame.left + global.pageXOffset);
      var y = pageY - (frame.top + global.pageYOffset);
      var width = readout.offsetWidth;
      var height = readout.offsetHeight;
      var above = y - height - 16;
      var below = y + 20;
      var shows = function (top) { return frame.top + top >= first + 4 && frame.top + top + height <= last - 4; };
      var top;
      if (above >= 0 && shows(above)) top = above;
      else if (shows(below)) top = below;
      else if (shows(above)) top = above;
      /* neither fits, as on a phone held sideways: as near below the point as the screen allows */
      else top = Math.max(first + 4, Math.min(frame.top + below, last - height - 4)) - frame.top;
      var from = seen ? Math.max(0, seen.offsetLeft - frame.left) : 0;
      var to = seen ? Math.min(frame.width, seen.offsetLeft + seen.width - frame.left) : frame.width;
      readout.style.left = Math.max(from, Math.min(x - width / 2, to - width)) + "px";
      readout.style.top = top + "px";
    }

    function watch(result) {
      result.view.addSignalListener("phs_pick", function (name, value) {
        if (value) release(result.view);
        showCard();
      });
      result.view.addSignalListener("phs_hover", showCard);
    }

    /* a tap or click beside the drawing releases the selection; a scroll gesture ends in no pointerup and keeps it */
    function pointerElsewhere(event) {
      var target = event.target;
      if (readout.contains(target)) return;
      if (viewBox.contains(target) && target.closest("svg")) return;
      release();
    }

    function onKey(event) {
      if (event.key !== "Escape") return;
      release();
      readout.textContent = "";
    }

    /* one panel per select of the document: the select and the place of its chart */
    function buildPanels() {
      viewBox.textContent = "";
      viewBox.classList.add("phs-panels");
      panels = doc.selects.map(function (select) {
        var box = element("div", "phs-panel");
        var label = element("label", "phs-select");
        var name = element("span", "", select.label);
        label.appendChild(name);
        var input = element("select");
        select.options.forEach(function (option) {
          var o = element("option", "", option.label);
          o.value = option.id;
          input.appendChild(o);
        });
        input.value = select.default;
        var panel = { id: select.id, box: box, name: name, input: input, host: element("div", "phs-host"), result: null, chosen: false };
        input.addEventListener("change", function () { panel.chosen = true; render(); });
        label.appendChild(input);
        box.appendChild(label);
        box.appendChild(panel.host);
        viewBox.appendChild(box);
        return panel;
      });
    }

    function currentMode() {
      if (!doc.modes) return null;
      return doc.modes.options.filter(function (o) { return o.id === mode; })[0];
    }

    /* show the panels of the view and label their selects; every select keeps its value */
    function applyMode() {
      var m = currentMode();
      if (!m) return;
      panels.forEach(function (panel) {
        panel.box.hidden = m.selects.indexOf(panel.id) === -1;
        if (m.labels[panel.id]) panel.name.textContent = m.labels[panel.id];
        /* cleared, so that the width of the new layout is measured and not that of the old chart */
        if (panel.result) panel.result.finalize();
        panel.result = null;
        panel.host.textContent = "";
      });
      /* a comparison of a country with itself says nothing: a second select the reader has not set moves on */
      var shown = panels.filter(function (panel) { return !panel.box.hidden; });
      if (shown.length === 2 && !shown[1].chosen && shown[0].input.value === shown[1].input.value) {
        var other = doc.selects.map(function (s) { return s.default; })
          .filter(function (value) { return value !== shown[0].input.value; })[0];
        if (other) shown[1].input.value = other;
      }
    }

    function buildModes() {
      var set = element("fieldset", "phs-control");
      set.appendChild(element("legend", "phs-visually-hidden", doc.modes.label));
      doc.modes.options.forEach(function (option) {
        var label = element("label");
        var input = element("input");
        input.type = "radio";
        input.name = id + "-mode";
        input.value = option.id;
        input.checked = option.id === mode;
        input.addEventListener("change", function () {
          mode = option.id;
          applyMode();
          render();
        });
        label.appendChild(input);
        label.appendChild(element("span", "", option.label));
        set.appendChild(label);
      });
      controls.appendChild(set);
    }

    function available(measure, basis) {
      return Object.keys(doc.views).filter(function (k) {
        var v = doc.views[k];
        return (measure == null || v.measure === measure) && (basis == null || v.basis === basis);
      });
    }

    function syncControls() {
      var view = doc.views[key];
      controls.querySelectorAll("input[data-control]").forEach(function (input) {
        var control = input.getAttribute("data-control");
        input.checked = view[control] === input.value;
        /* a basis that does not exist for the selected measure is not offered */
        if (control === "basis") input.disabled = available(view.measure, input.value).length === 0;
      });
    }

    function buildControls() {
      controls.textContent = "";
      (doc.controls || []).forEach(function (control) {
        var set = element("fieldset", "phs-control");
        set.appendChild(element("legend", "phs-visually-hidden", control.label));
        control.options.forEach(function (option) {
          var label = element("label");
          var input = element("input");
          input.type = "radio";
          input.name = id + "-" + control.id;
          input.value = option.id;
          input.setAttribute("data-control", control.id);
          input.addEventListener("change", function () {
            var view = doc.views[key];
            var measure = control.id === "measure" ? option.id : view.measure;
            var basis = control.id === "basis" ? option.id : view.basis;
            var hit = available(measure, basis)[0] || available(measure, null)[0];
            if (hit) { key = hit; render(); }
          });
          label.appendChild(input);
          label.appendChild(element("span", "", option.label));
          set.appendChild(label);
        });
        controls.appendChild(set);
      });
    }

    function render() {
      if (dead) return Promise.resolve();
      var turn = ++sequence;
      var view = doc.views[key];
      var t = themeTokens(doc, root);
      root.classList.add("phs-live");
      var box = viewBox.clientWidth || plate.clientWidth || 600;
      width = box;
      var tokens = Object.assign({ map_label: doc.tokens.sizes.map_label }, t);
      var isMap = view.spec.usermeta && view.spec.usermeta.kind === "map";
      var mapWidth = 0;
      if (isMap) {
        mapWidth = Math.min(box, 560);
        tokens.map_label = Math.max(8, Math.round(doc.tokens.sizes.map_label * Math.min(1, mapWidth / 480)));
      }
      syncControls();
      readout.textContent = "";
      var draw = function (spec, fields) {
        var target = element("div", "phs-canvas");
        return embed(target, spec, {
          actions: false,
          formatLocale: numberLocale(doc.numbers),
          renderer: "svg",
          config: vegaConfig(doc, t),
          /* the card is the only display of values: without a handler Vega would set title attributes */
          tooltip: function () {},
          patch: function (compiled) { return addInteraction(compiled, fields, t.text, !hovering || hovering.matches); }
        }).then(function (result) {
          return { result: result, target: target };
        });
      };
      var fail = function (error) {
        root.classList.remove("phs-live");
        if (global.console) global.console.error("phs-figure " + doc.id + ": " + error.message);
        throw error;
      };
      if (panels) {
        return Promise.all(panels.filter(function (panel) { return !panel.box.hidden; }).map(function (panel) {
          var spec = resolve(view.spec, tokens, {});
          spec.data = { values: doc.data[panel.input.value] };
          spec.width = panel.host.clientWidth || box;
          return draw(spec, tooltipFields(view.spec)).then(function (drawn) {
            if (turn !== sequence) { drawn.result.finalize(); return; }
            if (panel.result) panel.result.finalize();
            panel.result = drawn.result;
            panel.host.textContent = "";
            panel.host.appendChild(drawn.target);
            drawn.result.view.resize().run();
            watch(drawn.result);
          });
        })).then(function () { drawLegend(legendBox, view.legend, t, 0); }).catch(fail);
      }
      var spec = resolve(view.spec, tokens, doc.geometry || {});
      var concat = !!spec.hconcat;
      if (isMap) {
        spec.width = mapWidth;
        spec.height = Math.round(mapWidth * view.spec.usermeta.aspect);
      } else if (concat) {
        fitPanels(spec, box);
      } else {
        spec.width = box;
      }
      var layers = concat ? [].concat.apply([], view.spec.hconcat.map(function (chart) { return chart.layer; })) : null;
      return draw(spec, tooltipFields(layers ? { layer: layers } : view.spec)).then(function (drawn) {
        if (turn !== sequence) { drawn.result.finalize(); return; }
        if (current) current.finalize();
        current = drawn.result;
        viewBox.textContent = "";
        viewBox.appendChild(drawn.target);
        drawn.result.view.resize().run();
        drawLegend(legendBox, view.legend, t, mapWidth);
        watch(drawn.result);
      }).catch(fail);
    }

    buildControls();
    if (doc.selects) {
      root.classList.add("phs-live");
      buildPanels();
      if (doc.modes) {
        buildModes();
        applyMode();
      }
    }
    var done = render();

    /* redraw when the theme or the width changes; a redraw releases the selection */
    var observer = new MutationObserver(function () { render(); });
    observer.observe(document.documentElement, { attributes: true, attributeFilter: ["data-theme"] });
    var query = global.matchMedia ? global.matchMedia("(prefers-color-scheme: dark)") : null;
    var recolour = function () { render(); };
    if (query && query.addEventListener) query.addEventListener("change", recolour);
    /* a mouse or trackpad attached or removed */
    if (hovering && hovering.addEventListener) hovering.addEventListener("change", recolour);
    var timer = null;
    var sizes = global.ResizeObserver ? new ResizeObserver(function () {
      var now = viewBox.clientWidth;
      if (now && Math.abs(now - width) > 4) {
        clearTimeout(timer);
        timer = setTimeout(render, 120);
      }
    }) : null;
    if (sizes) sizes.observe(viewBox);
    document.addEventListener("pointerup", pointerElsewhere);
    document.addEventListener("keydown", onKey);

    root.phsFigure = { destroy: function () {
      dead = true;
      sequence++;
      clearTimeout(timer);
      observer.disconnect();
      if (sizes) sizes.disconnect();
      if (query && query.removeEventListener) query.removeEventListener("change", recolour);
      if (hovering && hovering.removeEventListener) hovering.removeEventListener("change", recolour);
      document.removeEventListener("pointerup", pointerElsewhere);
      document.removeEventListener("keydown", onKey);
      (panels ? panels.map(function (panel) { return panel.result; }) : [current]).forEach(function (result) {
        if (result) result.finalize();
      });
      current = null;
      panels = null;
      [controls, viewBox, legendBox, readout].forEach(function (box) { box.textContent = ""; });
      viewBox.classList.remove("phs-panels");
      root.classList.remove("phs-live");
    } };
    return done;
  }

  function destroy(root) {
    if (!root.phsFigure) return;
    root.phsFigure.destroy();
    delete root.phsFigure;
  }

  /* hydrate every [data-phs-figure] on the page; the document is inline (script.phs-doc) or fetched */
  function auto(embed) {
    return Promise.all(Array.prototype.map.call(document.querySelectorAll("[data-phs-figure]"), function (root) {
      var inline = root.querySelector("script.phs-doc");
      var load = inline
        ? Promise.resolve().then(function () { return JSON.parse(inline.textContent); })
        : fetch(root.getAttribute("data-phs-figure")).then(function (r) {
          if (!r.ok) throw new Error(r.status + " " + r.url);
          return r.json();
        });
      return load.then(function (doc) { return hydrate(root, doc, embed); })
        .catch(function (error) { if (global.console) global.console.error(error); });
    }));
  }

  global.PhsFigure = { version: VERSION, licence: LICENCE, hydrate: hydrate, destroy: destroy, auto: auto };
})(typeof globalThis !== "undefined" ? globalThis : window);
