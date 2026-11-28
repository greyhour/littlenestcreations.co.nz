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

    // Update the ticks, the subtotal, shipping and total and the bundle deal, and stop an empty order being sent.
    // Returns the subtotal (the pieces only, without shipping).
    var refresh = function () {
      var total = 0;
      rows.forEach(function (row) {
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
    refresh();
    window.addEventListener('pageshow', refresh);

    // Add a piece to the order (or one of each for a bundle),
    // or highlight the choices when a photo shows two kinds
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
      if (picked.some(function (row) { return row.hasAttribute('data-colours'); })) {
        note += ' Tell me your colours in the box below.';
      }
      basketNote.textContent = note;
      refresh();
      rows.forEach(function (row) { row.classList.toggle('is-flash', picked.indexOf(row) !== -1); });
      clearTimeout(flashTimer);
      flashTimer = setTimeout(function () {
        rows.forEach(function (row) { row.classList.remove('is-flash'); });
      }, 3000);
    };

    // "Order" buttons on the shop photos
    document.querySelectorAll('[data-order]').forEach(function (link) {
      link.addEventListener('click', function () { pick(link.dataset.order, link.hasAttribute('data-bundle')); });
    });

    // Order buttons on other pages (like the gallery) link here with the piece in the address,
    // e.g. ./?order=bunny-toy#order-form, so it's already in "Your order" when the page opens
    if (window.URLSearchParams) {
      var params = new URLSearchParams(window.location.search);
      if (params.get('order')) {
        pick(params.get('order'), params.has('bundle'));
        // tidy the address so a refresh doesn't add it again
        if (window.history && history.replaceState) history.replaceState(null, '', window.location.pathname + window.location.hash);
      }
    }

    if (window.fetch) {
      orderForm.addEventListener('submit', function (event) {
        event.preventDefault();
        var total = refresh();
        if (!total) { orderForm.reportValidity(); return; }
        var fields = new FormData(orderForm);
        var text = function (key) { return String(fields.get(key) || '').trim(); };
        var name = text('name');
        var lines = rows.filter(quantity).map(function (row) {
          var n = quantity(row);
          return n + ' × ' + itemName(row) + ' (' + money(n * Number(row.dataset.price)) + ')';
        });
        var sets = bundles();
        if (sets) lines.push('Bundle deal: ' + bundleText(sets) + ' (-' + money(sets * bundleSaving) + ')');

        var data = {
          access_key: text('access_key'),
          subject: 'New order from ' + (name || 'the website') + ' | Little Nest Creations',
          from_name: text('from_name'),
          name: name,
          email: text('email')
        };
        if (text('Phone')) data.Phone = text('Phone');
        data.Order = lines.join('\n');
        data.Subtotal = money(total);
        data.Shipping = shipping ? money(shipping) + ' (flat rate)' : 'Free';
        data.Total = money(total + shipping);
        data['Delivery address'] = text('Delivery address');
        if (text('Colours and details')) data['Colours and details'] = text('Colours and details');
        if (fields.has('botcheck')) data.botcheck = fields.get('botcheck');

        sendForm(orderForm, data, "Sorry, your order didn't send. Please try again, or message me on Instagram or Facebook.", function () {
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
