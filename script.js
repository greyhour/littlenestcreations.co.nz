// Little Nest Creations: shared by every page. Each part only runs when its section is on the page.
(function () {
  'use strict';

  // Footer year
  var year = document.getElementById('year');
  if (year) year.textContent = new Date().getFullYear();

  // Soft border under the header once the page scrolls
  var header = document.querySelector('.site-header');
  var onScroll = function () { header.classList.toggle('is-scrolled', window.scrollY > 8); };
  onScroll();
  window.addEventListener('scroll', onScroll, { passive: true });

  // Buttons like "Ask about a custom piece" pre-select the enquiry type
  var enquiry = document.getElementById('enquiry');
  document.querySelectorAll('[data-enquiry]').forEach(function (link) {
    link.addEventListener('click', function () { if (enquiry) enquiry.value = link.dataset.enquiry; });
  });

  // ---------- Photo viewer ----------
  // Shop photos and gallery photos each open as their own set
  var viewable = Array.prototype.slice.call(document.querySelectorAll('.product__media, .gallery__link'));
  var links = [];
  var dialog = document.getElementById('lightbox');
  if (dialog && typeof dialog.showModal === 'function' && viewable.length) {
    var img = dialog.querySelector('.lightbox__img');
    var caption = dialog.querySelector('.lightbox__caption');
    var count = dialog.querySelector('.lightbox__count');
    var current = 0;
    var opener = null;
    var upgradedFor = null;
    // Swap in the large photo only when the small one would look blurry on this screen
    var upgrade = function () {
      var link = links[current];
      if (!dialog.open || upgradedFor === link || !img.naturalWidth) return;
      var needed = img.getBoundingClientRect().width * (window.devicePixelRatio || 1);
      if (needed <= img.naturalWidth * 1.15) return;
      upgradedFor = link;
      var large = new Image();
      large.onload = function () { if (dialog.open && links[current] === link) img.src = large.src; };
      large.src = link.href;
    };
    img.addEventListener('load', upgrade);
    var show = function (index) {
      current = (index + links.length) % links.length;
      var link = links[current];
      var thumb = link.querySelector('img');
      upgradedFor = null;
      img.src = thumb.currentSrc || thumb.src; // already loaded, so it appears instantly
      img.alt = thumb.alt;
      caption.textContent = link.dataset.caption || '';
      count.textContent = (current + 1) + ' / ' + links.length;
    };
    viewable.forEach(function (link) {
      link.addEventListener('click', function (event) {
        if (event.metaKey || event.ctrlKey || event.shiftKey || event.altKey || event.button !== 0) return;
        event.preventDefault();
        var section = link.closest('section');
        links = viewable.filter(function (other) { return other.closest('section') === section; });
        opener = link;
        show(links.indexOf(link));
        dialog.showModal();
        requestAnimationFrame(upgrade);
      });
    });
    dialog.querySelector('.lightbox__prev').addEventListener('click', function () { show(current - 1); });
    dialog.querySelector('.lightbox__next').addEventListener('click', function () { show(current + 1); });
    dialog.querySelector('.lightbox__close').addEventListener('click', function () { dialog.close(); });
    dialog.addEventListener('click', function (event) {
      if (event.target === dialog || event.target.classList.contains('lightbox__figure')) dialog.close();
    });
    dialog.addEventListener('keydown', function (event) {
      if (event.key === 'ArrowLeft') show(current - 1);
      if (event.key === 'ArrowRight') show(current + 1);
    });
    dialog.addEventListener('close', function () {
      img.removeAttribute('src');
      if (opener) opener.focus();
    });
    var touchX = null;
    dialog.addEventListener('touchstart', function (event) { touchX = event.touches[0].clientX; }, { passive: true });
    dialog.addEventListener('touchend', function (event) {
      if (touchX === null) return;
      var dx = event.changedTouches[0].clientX - touchX;
      if (Math.abs(dx) > 50) show(current + (dx < 0 ? 1 : -1));
      touchX = null;
    });
  }

  // ---------- Sending forms (Web3Forms) ----------
  // Both forms email Samantha through Web3Forms. Without JavaScript they still post normally.
  var sendForm = function (form, data, failMessage, onSent) {
    var button = form.querySelector('button[type="submit"]');
    var buttonHtml = button.innerHTML;
    var status = form.querySelector('.form-status');
    button.disabled = true;
    button.textContent = 'Sending…';
    status.className = 'form-status';
    status.textContent = '';

    fetch('https://api.web3forms.com/submit', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json', 'Accept': 'application/json' },
      body: JSON.stringify(data)
    })
      .then(function (response) {
        return response.json().catch(function () { return {}; }).then(function (json) {
          if (!response.ok || json.success === false) throw new Error(json.message || ('HTTP ' + response.status));
          return true;
        });
      })
      .catch(function (error) {
        console.error('Form error:', error);
        status.classList.add('is-error');
        status.textContent = failMessage;
        return false;
      })
      .then(function (sent) {
        button.disabled = false;
        button.innerHTML = buttonHtml;
        if (sent) onSent();
      });
  };
  // Swap the form for its thank-you panel, and back again
  var thankYou = function (form, panel, name) {
    var title = panel.querySelector('h3');
    form.reset();
    form.hidden = true;
    title.textContent = name ? 'Thank you, ' + name.split(' ')[0] + '!' : 'Thank you!';
    panel.hidden = false;
    title.focus();
  };
  var showFormAgain = function (form, panel) {
    panel.hidden = true;
    form.hidden = false;
  };

  // ---------- Order form ----------
  var orderForm = document.getElementById('order-form');
  if (orderForm) {
    var rows = Array.prototype.slice.call(orderForm.querySelectorAll('.basket__item'));
    var subtotal = document.getElementById('order-subtotal');
    var shippingCost = document.getElementById('order-shipping');
    var orderTotal = document.getElementById('order-total');
    var basketNote = document.getElementById('basket-note');
    var orderSuccess = document.getElementById('order-success');
    var flashTimer = null;

    var qtyInput = function (row) { return row.querySelector('.qty__input'); };
    var itemName = function (row) { return row.querySelector('.basket__name').textContent; };
    var quantity = function (row) {
      var field = qtyInput(row);
      var n = parseInt(field.value, 10);
      return isNaN(n) || n < 0 ? 0 : Math.min(n, parseInt(field.max, 10) || 20);
    };
    var money = function (n) { return '$' + (n % 1 ? n.toFixed(2) : n); };
    // The order lines for a list of names like "wreath candy-cane"
    var rowsFor = function (ids) {
      return String(ids || '').split(' ').map(function (id) {
        return rows.filter(function (row) { return row.dataset.product === id; })[0];
      }).filter(Boolean);
    };

    // Bundle deal: one of each bundle piece costs data-bundle-price together
    var basket = orderForm.querySelector('.basket') || orderForm;
    var dealLine = document.getElementById('basket-deal');
    var bundleRows = rowsFor(basket.dataset.bundle);
    var bundlePrice = Number(basket.dataset.bundlePrice) || 0;
    var bundleName = basket.dataset.bundleName || 'bundle';
    var bundleSaving = bundleRows.length > 1 && bundlePrice
      ? bundleRows.reduce(function (sum, row) { return sum + Number(row.dataset.price); }, 0) - bundlePrice
      : 0;
    // How many full sets are in the order
    var bundles = function () {
      return bundleSaving > 0 ? Math.min.apply(null, bundleRows.map(quantity)) : 0;
    };
    // Flat shipping for the whole order, from data-shipping on the "Your order" box
    var shipping = Number(basket.dataset.shipping) || 0;
    var bundleText = function (sets) {
      return (sets > 1 ? sets + ' × ' : '') + bundleName + ' for ' + money(bundlePrice) + (sets > 1 ? ' each' : '');
    };
    var dealShown = '';
    var showDeal = function (sets) {
      var message = '';
      var missing = bundleRows.filter(function (row) { return !quantity(row); });
      if (sets) {
        message = bundleText(sets) + '. You save ' + money(sets * bundleSaving) + '.';
      } else if (bundleSaving > 0 && missing.length < bundleRows.length) {
        message = 'add a ' + missing.map(function (row) { return itemName(row).toLowerCase(); }).join(' and a ') +
          ' and get both for ' + money(bundlePrice) + '.';
      }
      if (!dealLine || message === dealShown) return;
      dealShown = message;
      dealLine.textContent = '';
      if (message) {
        var label = document.createElement('strong');
        label.textContent = 'Bundle deal: ';
        dealLine.appendChild(label);
        dealLine.appendChild(document.createTextNode(message));
      }
      dealLine.hidden = !message;
    };

    // ---------- Colours ----------
    // Lines in "Your order" with data-colours (the bunnies and comforters) are made in a body and collar colour that
    // people choose, on the piece's shop card or with its Add button in "Your order". Each colour combination gets
    // its own line under the piece, with its own number. The colours are listed on the "Your order" box as a name and
    // a swatch colour code, e.g. data-body-colours="Soft yellow #F0DCA8, Blush pink #E8BDBC"
    var colourList = function (text) {
      return String(text || '').split(',').map(function (item) {
        var match = item.trim().match(/^(.*?)\s*(#[0-9a-f]{3,8})?$/i);
        return { name: match[1], swatch: match[2] || '' };
      }).filter(function (colour) { return colour.name; });
    };
    var parts = [
      { key: 'body', label: 'Body', colours: colourList(basket.dataset.bodyColours) },
      { key: 'collar', label: 'Collar', colours: colourList(basket.dataset.collarColours) }
    ].filter(function (part) { return part.colours.length; });
    var hasColours = function (row) { return parts.length > 0 && row.hasAttribute('data-colours'); };
    var colourRows = rows.filter(hasColours);
    var swatchOf = function (key, name) {
      var part = parts.filter(function (p) { return p.key === key; })[0];
      var colour = part ? part.colours.filter(function (c) { return c.name === name; })[0] : null;
      return colour ? colour.swatch : '';
    };
    var sameColours = function (a, b) { return parts.every(function (part) { return a[part.key] === b[part.key]; }); };
    var capitalise = function (text) { return text.charAt(0).toUpperCase() + text.slice(1); };
    var withA = function (word) { return (/^[aeiou]/i.test(word) ? 'an ' : 'a ') + word; };
    // e.g. "with a navy collar", or "with navy collars" for more than one
    var collarWords = function (choice, many) {
      if (!choice.collar) return '';
      var colour = choice.collar.toLowerCase();
      return ' with ' + (many ? colour + ' collars' : withA(colour) + ' collar');
    };
    // The piece in words, e.g. "soft yellow bunny baby toy with a navy collar"
    var phrase = function (row, choice, many) {
      var name = (many ? qtyInput(row).name : itemName(row)).toLowerCase();
      return (choice.body ? choice.body.toLowerCase() + ' ' : '') + name + collarWords(choice, many);
    };
    // The colours for the order email, e.g. "soft yellow body, navy collar"
    var describe = function (choice) {
      return parts.filter(function (part) { return choice[part.key]; }).map(function (part) {
        return choice[part.key].toLowerCase() + ' ' + part.label.toLowerCase();
      }).join(', ');
    };

    // A little drawing of the piece in its colours: a bunny or a bear, going by its name in "Your order"
    var collarPuffs = '<g class="toy__collar">' +
      '<circle cx="12" cy="34" r="3.1"/><circle cx="16" cy="34" r="3.1"/><circle cx="20" cy="34" r="3.1"/>' +
      '<circle cx="24" cy="34" r="3.1"/><circle cx="28" cy="34" r="3.1"/><circle cx="14" cy="36.4" r="2.7"/>' +
      '<circle cx="18" cy="36.4" r="2.7"/><circle cx="22" cy="36.4" r="2.7"/><circle cx="26" cy="36.4" r="2.7"/></g>';
    var toyShapes = {
      bunny: '<g class="toy__body"><ellipse cx="15.2" cy="11" rx="4.1" ry="8.6" transform="rotate(-11 15.2 19)"/>' +
        '<ellipse cx="24.8" cy="11" rx="4.1" ry="8.6" transform="rotate(11 24.8 19)"/></g>' +
        '<g class="toy__shade"><ellipse cx="15.2" cy="11.8" rx="1.8" ry="5.6" transform="rotate(-11 15.2 19)"/>' +
        '<ellipse cx="24.8" cy="11.8" rx="1.8" ry="5.6" transform="rotate(11 24.8 19)"/></g>' +
        '<circle class="toy__body" cx="20" cy="24.5" r="10"/>' + collarPuffs,
      bear: '<g class="toy__body"><circle cx="11.6" cy="15.4" r="4.4"/><circle cx="28.4" cy="15.4" r="4.4"/></g>' +
        '<g class="toy__shade"><circle cx="11.6" cy="15.4" r="2.1"/><circle cx="28.4" cy="15.4" r="2.1"/></g>' +
        '<ellipse class="toy__body" cx="20" cy="24.5" rx="11.2" ry="10"/>' + collarPuffs,
      plain: '<circle class="toy__body" cx="20" cy="23" r="11"/>' + collarPuffs
    };
    var makeToy = function () {
      var holder = document.createElement('span');
      holder.innerHTML = '<svg class="toy" viewBox="0 0 40 40" aria-hidden="true" focusable="false"></svg>';
      return holder.firstChild;
    };
    var paintToy = function (toy, row, choice) {
      var name = itemName(row);
      var shape = /bear/i.test(name) ? 'bear' : /bunny|rabbit/i.test(name) ? 'bunny' : 'plain';
      if (toy.getAttribute('data-shape') !== shape) {
        toy.setAttribute('data-shape', shape);
        toy.innerHTML = toyShapes[shape];
      }
      parts.forEach(function (part) {
        var swatch = swatchOf(part.key, choice[part.key]);
        if (swatch) toy.style.setProperty('--' + part.key, swatch);
        else toy.style.removeProperty('--' + part.key);
      });
    };

    // Colour swatches to tap, one row for the body and one for the collar (and a Bunny | Bear switch when there are
    // two kinds), for a shop card or for the Add button in "Your order"
    var pickers = 0;
    var makePicker = function (kinds, kindsLabel) {
      pickers += 1;
      var id = 'pick-' + pickers;
      var picker = { el: document.createElement('div'), row: kinds[0], choice: {}, parts: {}, onChange: function () {} };
      picker.el.className = 'picker';
      if (kinds.length > 1) {
        var names = kinds.map(itemName);
        var lastWord = function (name) { return name.slice(name.lastIndexOf(' ') + 1); };
        var shared = names.every(function (name) { return name.indexOf(' ') > 0 && lastWord(name) === lastWord(names[0]); });
        var switcher = document.createElement('div');
        switcher.className = 'picker__kinds';
        switcher.setAttribute('role', 'radiogroup');
        switcher.setAttribute('aria-label', kindsLabel || 'Kind');
        kinds.forEach(function (row, i) {
          var option = document.createElement('label');
          option.className = 'picker__kind';
          var input = document.createElement('input');
          input.type = 'radio';
          input.name = id + '-kind';
          input.value = row.dataset.product;
          input.checked = i === 0;
          input.addEventListener('change', function () {
            picker.row = row;
            picker.onChange('kind');
          });
          var text = document.createElement('span');
          // "Bunny" and "Bear" rather than "Bunny comforter" and "Bear comforter"
          text.textContent = shared ? names[i].slice(0, names[i].lastIndexOf(' ')) : names[i];
          option.appendChild(input);
          option.appendChild(text);
          switcher.appendChild(option);
        });
        picker.el.appendChild(switcher);
      }
      // A line under the swatches: a tip ("Choose your colours…"), what's still to choose, or a warning
      var hint = document.createElement('p');
      hint.className = 'picker__hint';
      hint.setAttribute('aria-live', 'polite');
      var hintKind = '';
      var say = function (text, kind) {
        hint.textContent = text;
        hintKind = text ? kind : '';
        hint.classList.toggle('is-tip', kind === 'tip');
      };
      var missing = function () { return parts.filter(function (part) { return !picker.choice[part.key]; }); };
      var missingText = function () {
        var left = missing();
        return left.length ? 'Please choose a ' + left.map(function (part) { return part.label.toLowerCase(); }).join(' and ') + ' colour.' : '';
      };
      parts.forEach(function (part) {
        var group = document.createElement('div');
        group.className = 'picker__part';
        var heading = document.createElement('p');
        heading.className = 'picker__label';
        var name = document.createElement('span');
        name.className = 'picker__name';
        name.id = id + '-' + part.key;
        name.textContent = part.label;
        var chosen = document.createElement('span');
        chosen.className = 'picker__chosen';
        chosen.setAttribute('aria-hidden', 'true');
        heading.appendChild(name);
        heading.appendChild(chosen);
        var swatches = document.createElement('div');
        swatches.className = 'picker__swatches';
        swatches.setAttribute('role', 'radiogroup');
        swatches.setAttribute('aria-labelledby', name.id);
        // the colour's name next to "Body" or "Collar", and the name under the pointer while choosing
        var showName = function (text, preview) {
          chosen.textContent = text || '';
          chosen.classList.toggle('is-preview', !!preview);
        };
        part.colours.forEach(function (colour) {
          var swatch = document.createElement('label');
          swatch.className = 'picker__swatch';
          var input = document.createElement('input');
          input.type = 'radio';
          input.name = id + '-' + part.key;
          input.value = colour.name;
          input.setAttribute('aria-label', colour.name);
          // the choice lives here, so don't let the browser bring back an old tick after a reload
          input.autocomplete = 'off';
          input.addEventListener('change', function () {
            picker.choice[part.key] = colour.name;
            showName(colour.name);
            group.classList.remove('is-missing');
            // keep "what's still to choose" up to date, and drop the tip once everything is chosen
            if (hintKind === 'missing' || (hintKind === 'tip' && !missing().length)) say(missingText(), 'missing');
            picker.onChange(part.key);
          });
          swatch.addEventListener('mouseenter', function () {
            if (picker.choice[part.key] !== colour.name) showName(colour.name, true);
          });
          swatch.addEventListener('mouseleave', function () { showName(picker.choice[part.key]); });
          var dot = document.createElement('span');
          if (colour.swatch) dot.style.setProperty('--swatch', colour.swatch);
          swatch.appendChild(input);
          swatch.appendChild(dot);
          swatches.appendChild(swatch);
        });
        group.appendChild(heading);
        group.appendChild(swatches);
        picker.el.appendChild(group);
        picker.parts[part.key] = { group: group, swatches: swatches, showName: showName };
      });
      picker.el.appendChild(hint);
      // Point out any colour still to choose. Returns true when they're all chosen.
      picker.check = function () {
        var left = missing();
        say(missingText(), 'missing');
        left.forEach(function (part) {
          var group = picker.parts[part.key].group;
          // start the little nudge again
          group.classList.remove('is-missing');
          void group.offsetWidth;
          group.classList.add('is-missing');
        });
        if (left.length) picker.parts[left[0].key].swatches.querySelector('input').focus();
        return !left.length;
      };
      picker.tip = function (text) { say(text, 'tip'); };
      picker.warn = function (text) { say(text, 'warn'); };
      picker.clear = function () {
        picker.el.querySelectorAll('.picker__swatch input').forEach(function (input) { input.checked = false; });
        picker.choice = {};
        parts.forEach(function (part) {
          picker.parts[part.key].showName('');
          picker.parts[part.key].group.classList.remove('is-missing');
        });
        say('', '');
        picker.onChange('clear');
      };
      picker.focus = function () {
        var input = picker.el.querySelector('.picker__part input:checked') || picker.el.querySelector('.picker__part input');
        if (input) input.focus({ preventScroll: true });
      };
      return picker;
    };

    // One line in "Your order" for each colour combination, with its own number
    var maxOf = function (row) { return parseInt(qtyInput(row).max, 10) || 20; };
    var linesOf = function (row) { return Array.prototype.slice.call(row.querySelectorAll('.variant')); };
    var lineInput = function (line) { return line.querySelector('.qty__input'); };
    var lineQty = function (line) {
      var n = parseInt(lineInput(line).value, 10);
      return isNaN(n) || n < 0 ? 0 : n;
    };
    var lineChoice = function (line) {
      var choice = {};
      parts.forEach(function (part) { if (line.dataset[part.key]) choice[part.key] = line.dataset[part.key]; });
      return choice;
    };
    var full = function (row) {
      return 'Your order already has ' + maxOf(row) + ' ' + qtyInput(row).name.toLowerCase() + '. If you need more, let me know in the box below.';
    };
    var flashed = [];
    var flash = function (elements) {
      flashed.forEach(function (el) { el.classList.remove('is-flash'); });
      flashed = elements;
      elements.forEach(function (el) { el.classList.add('is-flash'); });
      clearTimeout(flashTimer);
      flashTimer = setTimeout(function () {
        flashed.forEach(function (el) { el.classList.remove('is-flash'); });
        flashed = [];
      }, 3000);
    };
    var binIcon = '<svg class="qty__bin" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true">' +
      '<path d="M4.5 7h15M10 11v5.5M14 11v5.5M6.2 7l.8 11.3A1.9 1.9 0 0 0 8.9 20h6.2a1.9 1.9 0 0 0 1.9-1.7L17.8 7M9 7V5a1 1 0 0 1 1-1h4a1 1 0 0 1 1 1v2"/></svg>';
    var removeLine = function (row, line) {
      var hadFocus = line.contains(document.activeElement);
      line.parentNode.removeChild(line);
      basketNote.textContent = capitalise(phrase(row, lineChoice(line))) + ' removed from your order.';
      refresh();
      if (hadFocus) row.querySelector('.basket__add').focus();
    };
    var makeLine = function (row, choice) {
      var line = document.createElement('li');
      line.className = 'variant';
      parts.forEach(function (part) { if (choice[part.key]) line.dataset[part.key] = choice[part.key]; });
      var toy = makeToy();
      paintToy(toy, row, choice);
      var text = document.createElement('span');
      text.className = 'variant__text';
      var first = document.createElement('span');
      first.className = 'variant__colour';
      first.textContent = choice.body || capitalise(choice.collar.toLowerCase() + ' collar');
      text.appendChild(first);
      if (choice.body) text.appendChild(document.createTextNode(collarWords(choice)));
      // the same - and + as the other lines, for this colour combination only
      var qty = row.querySelector('.qty').cloneNode(true);
      var input = qty.querySelector('.qty__input');
      input.removeAttribute('id');
      input.removeAttribute('name');
      input.value = 1;
      input.setAttribute('aria-label', 'How many ' + phrase(row, choice, true));
      var minus = qty.querySelector('[data-step="-1"]');
      var plus = qty.querySelector('[data-step="1"]');
      minus.insertAdjacentHTML('beforeend', binIcon);
      plus.setAttribute('aria-label', 'Add another ' + phrase(row, choice));
      minus.addEventListener('click', function () {
        var n = lineQty(line) - 1;
        if (n < 1) { removeLine(row, line); return; }
        input.value = n;
        refresh();
      });
      plus.addEventListener('click', function () {
        if (quantity(row) >= maxOf(row)) { basketNote.textContent = full(row); return; }
        input.value = lineQty(line) + 1;
        refresh();
      });
      input.addEventListener('input', refresh);
      input.addEventListener('change', function () {
        var others = linesOf(row).reduce(function (sum, other) { return other === line ? sum : sum + lineQty(other); }, 0);
        var n = Math.min(lineQty(line), maxOf(row) - others);
        if (n < 1) { removeLine(row, line); return; }
        input.value = n;
        refresh();
      });
      line.appendChild(toy);
      line.appendChild(text);
      line.appendChild(qty);
      row.querySelector('.variants').appendChild(line);
      return line;
    };
    // The piece's own number (hidden) is the total of its colour lines, so the prices and totals add up as usual
    var syncLines = function (row) {
      var lines = linesOf(row);
      var total = 0;
      lines.forEach(function (line) {
        var n = lineQty(line);
        var one = lineInput(line).value !== '' && n <= 1;
        total += n;
        line.classList.toggle('is-one', one);
        line.querySelector('[data-step="-1"]').setAttribute('aria-label',
          one ? 'Remove ' + phrase(row, lineChoice(line)) + ' from your order' : 'Remove one ' + phrase(row, lineChoice(line)));
      });
      qtyInput(row).value = Math.min(total, maxOf(row));
    };

    // Update the ticks, the colour lines, the subtotal, shipping and total and the bundle deal,
    // and stop an empty order being sent. Returns the subtotal (the pieces only, without shipping).
    var refresh = function () {
      var total = 0;
      rows.forEach(function (row) {
        if (hasColours(row)) syncLines(row);
        var n = quantity(row);
        row.classList.toggle('is-selected', n > 0);
        total += n * Number(row.dataset.price);
      });
      var sets = bundles();
      total -= sets * bundleSaving;
      subtotal.textContent = money(total);
      // shipping is only added once something is in the order
      shippingCost.textContent = total ? (shipping ? money(shipping) : 'Free') : '–';
      orderTotal.textContent = money(total ? total + shipping : 0);
      showDeal(sets);
      qtyInput(rows[0]).setCustomValidity(total ? '' : 'Please add at least one piece to your order.');
      return total;
    };

    // The - and + buttons, and typing a number straight in
    rows.forEach(function (row) {
      var field = qtyInput(row);
      var max = parseInt(field.max, 10) || 20;
      row.querySelectorAll('.qty__btn').forEach(function (btn) {
        btn.addEventListener('click', function () {
          field.value = Math.min(max, Math.max(0, quantity(row) + Number(btn.dataset.step)));
          refresh();
        });
      });
      field.addEventListener('input', refresh);
      field.addEventListener('change', function () {
        field.value = quantity(row);
        refresh();
      });
    });

    // "Add" on the bunny and comforter lines in "Your order" opens their colour swatches right there,
    // and "Add to order" puts that colour combination in as its own line.
    // (Without JavaScript these lines keep their own - and + and people write the colours in the box below.)
    var choosers = [];
    var plusIcon = '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" aria-hidden="true"><path d="M12 6v12M6 12h12"/></svg>';
    colourRows.forEach(function (row) {
      var name = itemName(row).toLowerCase();
      var qty = row.querySelector('.qty');
      var label = row.querySelector('.basket__label');
      row.classList.add('basket__item--colours');
      // its own number is the total of its colour lines now, so the name no longer points at it
      if (label) label.removeAttribute('for');
      var add = document.createElement('button');
      add.type = 'button';
      add.className = 'basket__add';
      add.innerHTML = plusIcon + 'Add<span class="visually-hidden"></span>';
      add.lastChild.textContent = ' ' + withA(name);
      var chooser = document.createElement('div');
      chooser.className = 'chooser';
      chooser.id = 'choose-' + row.dataset.product;
      chooser.hidden = true;
      chooser.setAttribute('role', 'group');
      chooser.setAttribute('aria-label', 'Colours for ' + withA(name));
      add.setAttribute('aria-controls', chooser.id);
      add.setAttribute('aria-expanded', 'false');
      var picker = makePicker([row]);
      var actions = document.createElement('div');
      actions.className = 'chooser__actions';
      var preview = makeToy();
      paintToy(preview, row, {});
      var confirm = document.createElement('button');
      confirm.type = 'button';
      confirm.className = 'btn btn--primary btn--sm';
      confirm.textContent = 'Add to order';
      var cancel = document.createElement('button');
      cancel.type = 'button';
      cancel.className = 'chooser__cancel';
      cancel.textContent = 'Cancel';
      actions.appendChild(preview);
      actions.appendChild(confirm);
      actions.appendChild(cancel);
      chooser.appendChild(picker.el);
      chooser.appendChild(actions);
      var lines = document.createElement('ul');
      lines.className = 'variants';
      lines.setAttribute('role', 'list');
      lines.setAttribute('aria-label', 'Your ' + qtyInput(row).name.toLowerCase());
      qty.parentNode.insertBefore(add, qty.nextSibling);
      row.appendChild(chooser);
      row.appendChild(lines);
      picker.onChange = function () { paintToy(preview, row, picker.choice); };

      // quietly: when it's opened as the page loads, leave the scrolling to the address (#order-form)
      var open = function (quietly) {
        chooser.hidden = false;
        add.setAttribute('aria-expanded', 'true');
        picker.focus();
        if (!quietly && chooser.scrollIntoView) chooser.scrollIntoView({ block: 'nearest' });
      };
      var close = function () {
        chooser.hidden = true;
        add.setAttribute('aria-expanded', 'false');
        picker.clear();
      };
      var done = function () {
        if (!picker.check()) return;
        addLine(row, picker.choice, true);
        close();
        add.focus();
      };
      add.addEventListener('click', function () {
        if (chooser.hidden) open(); else close();
      });
      confirm.addEventListener('click', done);
      cancel.addEventListener('click', function () { close(); add.focus(); });
      chooser.addEventListener('keydown', function (event) {
        if (event.key === 'Escape') {
          event.preventDefault();
          close();
          add.focus();
        } else if (event.key === 'Enter' && event.target.type === 'radio') {
          // Enter would send the whole order, so add these colours instead
          event.preventDefault();
          done();
        }
      });
      choosers.push({ row: row, el: chooser, picker: picker, confirm: confirm, open: open, close: close });
    });

    refresh();
    window.addEventListener('pageshow', refresh);

    // Add a piece in its chosen colours as its own line in "Your order", e.g. { body: 'Soft yellow', collar: 'Navy' }.
    // again: when that colour combination is already there, add another (the Add button in "Your order" does this;
    // a shop card's Order button just says it's there already)
    var addLine = function (row, choice, again) {
      if (orderForm.hidden) showFormAgain(orderForm, orderSuccess);
      var what = phrase(row, choice);
      var line = linesOf(row).filter(function (other) { return sameColours(lineChoice(other), choice); })[0];
      if (line && !again) {
        basketNote.textContent = 'Your ' + what + " is already in your order. Use + if you'd like another.";
      } else if (quantity(row) >= maxOf(row)) {
        basketNote.textContent = full(row);
        line = null;
      } else if (line) {
        lineInput(line).value = lineQty(line) + 1;
        basketNote.textContent = 'Another ' + what + ' added. You now have ' + lineQty(line) + '.';
      } else {
        line = makeLine(row, choice);
        basketNote.textContent = capitalise(what) + ' added to your order.';
      }
      refresh();
      flash([line || row]);
      return line;
    };
    var chooserFor = function (row) { return choosers.filter(function (entry) { return entry.row === row; })[0]; };

    // Add a piece to the order (or one of each for a bundle). Pieces made in colours open their colour swatches
    // in "Your order" instead, as their colours still need choosing.
    var pick = function (ids, bundle) {
      var picked = rowsFor(ids);
      if (!picked.length) return;
      if (orderForm.hidden) showFormAgain(orderForm, orderSuccess);
      var note;
      if (bundle) {
        var missing = picked.filter(function (row) { return !quantity(row); });
        missing.forEach(function (row) { qtyInput(row).value = 1; });
        note = missing.length
          ? 'Bundle added to your order: ' + bundleText(1) + '.'
          : "The bundle is already in your order. Use + on both if you'd like another.";
      } else if (picked.every(hasColours)) {
        if (picked.length === 1) {
          chooserFor(picked[0]).open(true);
          note = 'Choose the colours for your ' + itemName(picked[0]).toLowerCase() + ', then press Add to order.';
        } else {
          note = 'Press Add next to the ' + picked.map(function (row) { return itemName(row).toLowerCase(); }).join(' or ') +
            " you'd like, to choose its colours.";
        }
      } else if (picked.length === 1) {
        var row = picked[0];
        if (quantity(row) === 0) {
          qtyInput(row).value = 1;
          note = itemName(row) + ' added to your order.';
        } else {
          note = itemName(row) + " is already in your order. Use + if you'd like another.";
        }
      } else {
        note = 'Choose how many ' + picked.map(function (row) {
          return qtyInput(row).name.toLowerCase();
        }).join(' and ') + " you'd like.";
      }
      basketNote.textContent = note;
      refresh();
      flash(picked);
    };

    // Shop photos in the chosen colour: a card can list them in a <template class="product__photos"> (see the
    // note above the shop cards in index.html). The new photo fades in once it has loaded.
    var swapPhoto = function (media, photo) {
      var source = photo.querySelector('img');
      var shown = media.querySelectorAll('img');
      shown = shown[shown.length - 1];
      // a newer choice wins over a photo that's still loading
      var turn = (Number(media.getAttribute('data-turn')) || 0) + 1;
      media.setAttribute('data-turn', turn);
      if (!source || !shown || shown.getAttribute('src') === source.getAttribute('src')) return;
      var next = document.importNode(source, true);
      var swap = function () {
        if (Number(media.getAttribute('data-turn')) !== turn) return;
        var imgs = media.querySelectorAll('img');
        var last = imgs[imgs.length - 1];
        media.setAttribute('href', photo.getAttribute('href'));
        media.setAttribute('data-caption', photo.getAttribute('data-caption') || '');
        next.classList.add('is-next');
        last.parentNode.insertBefore(next, last.nextSibling);
        requestAnimationFrame(function () {
          requestAnimationFrame(function () { next.classList.add('is-in'); });
        });
        setTimeout(function () {
          if (!media.contains(next)) return;
          // the older photos are covered by now
          imgs = media.querySelectorAll('img');
          for (var i = 0; i < imgs.length && imgs[i] !== next; i += 1) imgs[i].parentNode.removeChild(imgs[i]);
          next.classList.remove('is-next', 'is-in');
        }, 450);
      };
      if (next.decode) next.decode().then(swap, function () { if (next.naturalWidth) swap(); });
      else next.onload = swap;
    };
    var showPhoto = function (media, photos, picker) {
      var kind = picker.row.dataset.product;
      var body = picker.choice.body || '';
      var options = Array.prototype.filter.call(photos.content.querySelectorAll('a'), function (photo) {
        var kinds = photo.getAttribute('data-kind');
        return (photo.getAttribute('data-colour') || '') === body && (!kinds || kinds.split(' ').indexOf(kind) !== -1);
      });
      // a photo of just this kind (bunny or bear) beats one of both
      var best = options.filter(function (photo) { return photo.hasAttribute('data-kind'); })[0] || options[0];
      if (best) swapPhoto(media, best);
    };

    // "Order" buttons on the shop cards. Cards for pieces made in colours (the bunny toy and the comforters) get
    // body and collar swatches in place of the "Colour options available" note, a little drawing of the piece in
    // the chosen colours, and a photo in the chosen colour when there is one. Their Order button then adds the piece
    // in those colours as its own line in "Your order".
    var cards = [];
    document.querySelectorAll('[data-order]').forEach(function (link) {
      var bundle = link.hasAttribute('data-bundle');
      var kinds = rowsFor(link.dataset.order);
      var card = link.closest('.product');
      if (!card || bundle || !kinds.length || !kinds.every(hasColours)) {
        link.addEventListener('click', function () { pick(link.dataset.order, bundle); });
        return;
      }
      var title = card.querySelector('.product__title');
      var picker = makePicker(kinds, title ? title.textContent : '');
      var note = card.querySelector('.product__note .swatches');
      note = note ? note.parentNode : null;
      var buy = card.querySelector('.product__buy');
      if (note) note.parentNode.replaceChild(picker.el, note);
      else buy.parentNode.insertBefore(picker.el, buy);
      var toy = makeToy();
      paintToy(toy, picker.row, {});
      buy.classList.add('has-toy');
      buy.insertBefore(toy, link);
      var media = card.querySelector('.product__media');
      var photos = card.querySelector('template.product__photos');
      picker.onChange = function () {
        paintToy(toy, picker.row, picker.choice);
        if (media && photos && photos.content) showPhoto(media, photos, picker);
      };
      // load the colour photos once someone starts choosing, so they're ready to swap in
      var preload = function () {
        picker.el.removeEventListener('pointerenter', preload);
        picker.el.removeEventListener('focusin', preload);
        if (!photos || !photos.content) return;
        Array.prototype.forEach.call(photos.content.querySelectorAll('img'), function (img) {
          new Image().src = img.getAttribute('src');
        });
      };
      picker.el.addEventListener('pointerenter', preload);
      picker.el.addEventListener('focusin', preload);
      link.addEventListener('click', function (event) {
        // stay on the card until both colours are chosen
        if (!picker.check()) { event.preventDefault(); return; }
        addLine(picker.row, picker.choice);
      });
      cards.push({ card: card, picker: picker });
    });
    // The gallery's buttons link straight to these cards (e.g. ./#shop-bunny-toy), so say what to do there
    var target = window.location.hash.slice(1);
    cards.forEach(function (entry) {
      if (target && entry.card.id === target) entry.picker.tip('Choose your colours, then press Order.');
    });

    // A link with a piece in the address, e.g. ./?order=wreath#order-form, puts it in "Your order" when the page opens
    // (a bunny or comforter opens its colour swatches there instead). Older gallery links work this way.
    if (window.URLSearchParams) {
      var params = new URLSearchParams(window.location.search);
      if (params.get('order')) {
        pick(params.get('order'), params.has('bundle'));
        // tidy the address so a refresh doesn't add it again
        if (window.history && history.replaceState) history.replaceState(null, '', window.location.pathname + window.location.hash);
      }
    }

    // Colours chosen with an Add button but not added yet: point that out before the order is sent.
    // (This runs on the Send button's click, before the browser checks the form, so it comes first.)
    var sendButton = orderForm.querySelector('button[type="submit"]');
    if (sendButton) {
      sendButton.addEventListener('click', function (event) {
        var open = choosers.filter(function (entry) { return !entry.el.hidden; });
        var started = open.filter(function (entry) { return Object.keys(entry.picker.choice).length; })[0];
        if (started) {
          event.preventDefault();
          started.picker.warn('Press Add to order to add this ' + itemName(started.row).toLowerCase() + ', or Cancel.');
          flash([started.el]);
          started.el.scrollIntoView({ block: 'center' });
          started.confirm.focus({ preventScroll: true });
          return;
        }
        // an empty order with swatches open: ask for the colours rather than "add at least one piece"
        if (open.length && !refresh()) {
          event.preventDefault();
          open[0].picker.check();
          return;
        }
        open.forEach(function (entry) { entry.close(); });
      });
    }
    // Clear the colour lines when the form is cleared (after an order is sent)
    orderForm.addEventListener('reset', function () {
      colourRows.forEach(function (row) {
        linesOf(row).forEach(function (line) { line.parentNode.removeChild(line); });
      });
      choosers.forEach(function (entry) { entry.close(); });
    });

    // Every order gets a number so Samantha can match payments to orders, e.g. LN-2911-4821: the day and
    // month in New Zealand, then four random digits. (There's no database to count orders, so the numbers
    // don't run in sequence.) It fits the 12 characters of a bank payment's reference. Trying again after a
    // failed send keeps the same number, so an order that went twice still has one number; the next order gets a new one.
    var orderNumber = '';
    var newOrderNumber = function () {
      var now = new Date();
      var parts = {};
      try {
        new Intl.DateTimeFormat('en-NZ', { timeZone: 'Pacific/Auckland', day: '2-digit', month: '2-digit' })
          .formatToParts(now).forEach(function (part) { parts[part.type] = part.value; });
      } catch (e) { /* an older browser: the visitor's own date, below */ }
      var date = (parts.day || '') + (parts.month || '');
      if (!/^\d{4}$/.test(date)) date = ('0' + now.getDate()).slice(-2) + ('0' + (now.getMonth() + 1)).slice(-2);
      return 'LN-' + date + '-' + Math.floor(1000 + Math.random() * 9000);
    };

    if (window.fetch) {
      orderForm.addEventListener('submit', function (event) {
        event.preventDefault();
        var total = refresh();
        if (!total) { orderForm.reportValidity(); return; }
        var fields = new FormData(orderForm);
        var text = function (key) { return String(fields.get(key) || '').trim(); };
        var name = text('name');
        var lines = [];
        rows.filter(quantity).forEach(function (row) {
          var price = Number(row.dataset.price);
          if (!hasColours(row)) {
            var n = quantity(row);
            lines.push(n + ' × ' + itemName(row) + ' (' + money(n * price) + ')');
            return;
          }
          // one line for each colour combination, e.g. "2 × Bunny baby toy: soft yellow body, navy collar ($50)"
          linesOf(row).forEach(function (line) {
            var count = lineQty(line);
            if (count) lines.push(count + ' × ' + itemName(row) + ': ' + describe(lineChoice(line)) + ' (' + money(count * price) + ')');
          });
        });
        var sets = bundles();
        if (sets) lines.push('Bundle deal: ' + bundleText(sets) + ' (-' + money(sets * bundleSaving) + ')');

        if (!orderNumber) orderNumber = newOrderNumber();
        var number = orderNumber;
        var data = {
          access_key: text('access_key'),
          subject: 'New order ' + number + ' from ' + (name || 'the website') + ' | Little Nest Creations',
          from_name: text('from_name'),
          'Order number': number,
          name: name,
          email: text('email')
        };
        if (text('Phone')) data.Phone = text('Phone');
        data.Order = lines.join('\n');
        data.Subtotal = money(total);
        data.Shipping = shipping ? money(shipping) + ' (flat rate)' : 'Free';
        data.Total = money(total + shipping);
        data['Delivery address'] = text('Delivery address');
        if (text('Notes')) data.Notes = text('Notes');
        if (fields.has('botcheck')) data.botcheck = fields.get('botcheck');

        sendForm(orderForm, data, "Sorry, your order didn't send. Please try again, or message me on Instagram or Facebook.", function () {
          orderNumber = '';
          document.getElementById('order-number').textContent = number;
          thankYou(orderForm, orderSuccess, name);
          basketNote.textContent = '';
          refresh();
        });
      });
    }

    document.getElementById('order-again').addEventListener('click', function () {
      showFormAgain(orderForm, orderSuccess);
      orderForm.querySelector('.qty__btn[data-step="1"]').focus();
    });
  }

  // ---------- Contact form ----------
  var form = document.getElementById('contact-form');
  var formSuccess = document.getElementById('form-success');
  if (form && window.fetch) {
    form.addEventListener('submit', function (event) {
      event.preventDefault();
      var data = {};
      new FormData(form).forEach(function (value, key) { data[key] = value; });
      var name = String(data.name || '').trim();
      data.subject = (data.enquiry || 'New enquiry') + ' from ' + (name || 'the website') + ' | Little Nest Creations';
      sendForm(form, data, "Sorry, your message didn't send. Please try again, or message me on Instagram or Facebook.", function () {
        thankYou(form, formSuccess, name);
      });
    });

    document.getElementById('form-again').addEventListener('click', function () {
      showFormAgain(form, formSuccess);
      form.querySelector('#name').focus();
    });
  }
})();
