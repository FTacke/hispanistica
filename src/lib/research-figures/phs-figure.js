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
 * Classic script without dependencies of its own; needs vega, vega-lite and vega-embed (self-hosted).
 *   <script src="vega.min.js"></script><script src="vega-lite.min.js"></script><script src="vega-embed.min.js"></script>
 *   <script src="phs-figure.js"></script><script>PhsFigure.auto();</script>
 * or, from a bundler: import "./phs-figure.js"; globalThis.PhsFigure.hydrate(element, doc, vegaEmbed);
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

    readout.setAttribute("aria-live", "polite");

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
        input.addEventListener("change", function () { panel.chosen = true; readout.textContent = ""; render(); });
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
          readout.textContent = "";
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
      var draw = function (spec) {
        var target = element("div", "phs-canvas");
        return embed(target, spec, {
          actions: false,
          formatLocale: numberLocale(doc.numbers),
          renderer: "svg",
          config: vegaConfig(doc, t),
          tooltip: { theme: t.mode }
        }).then(function (result) {
          return { result: result, target: target };
        });
      };
      /* touch screens have no hover: a tap (click) writes the values below the figure */
      var listen = function (result, fieldsOf) {
        var fields = tooltipFields(fieldsOf);
        result.view.addEventListener("click", function (event, item) {
          var datum = item && item.datum;
          var parts = [];
          if (datum) {
            fields.forEach(function (f) {
              var value = lookup(f.field, datum);
              if (value != null && value !== "") parts.push(f.title + ": " + value);
            });
          }
          readout.textContent = parts.join(" · ");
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
          return draw(spec).then(function (drawn) {
            if (turn !== sequence) { drawn.result.finalize(); return; }
            if (panel.result) panel.result.finalize();
            panel.result = drawn.result;
            panel.host.textContent = "";
            panel.host.appendChild(drawn.target);
            drawn.result.view.resize().run();
            listen(drawn.result, view.spec);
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
      return draw(spec).then(function (drawn) {
        if (turn !== sequence) { drawn.result.finalize(); return; }
        if (current) current.finalize();
        current = drawn.result;
        viewBox.textContent = "";
        viewBox.appendChild(drawn.target);
        drawn.result.view.resize().run();
        drawLegend(legendBox, view.legend, t, mapWidth);
        if (concat) listen(drawn.result, { layer: [].concat.apply([], view.spec.hconcat.map(function (chart) { return chart.layer; })) });
        else listen(drawn.result, view.spec);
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

    /* redraw when the theme or the width changes */
    var observer = new MutationObserver(function () { render(); });
    observer.observe(document.documentElement, { attributes: true, attributeFilter: ["data-theme"] });
    if (global.matchMedia) {
      var query = global.matchMedia("(prefers-color-scheme: dark)");
      if (query.addEventListener) query.addEventListener("change", function () { render(); });
    }
    if (global.ResizeObserver) {
      var timer = null;
      new ResizeObserver(function () {
        var now = viewBox.clientWidth;
        if (now && Math.abs(now - width) > 4) {
          clearTimeout(timer);
          timer = setTimeout(render, 120);
        }
      }).observe(viewBox);
    }
    return done;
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

  global.PhsFigure = { version: "1", hydrate: hydrate, auto: auto };
})(typeof globalThis !== "undefined" ? globalThis : window);
