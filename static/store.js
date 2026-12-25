const $ = (s) => document.querySelector(s);
const main = $('main'),
  modal = $('#modal');
const money = (n) => '₹' + n.toLocaleString('en-IN');
const safe = (s) =>
  String(s).replace(
    /[&<>"']/g,
    (c) =>
      ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' })[
        c
      ],
  );
const icon = (n, d = 23) =>
  `<svg width="${d}" height="${d}" viewBox="0 0 24 24" stroke="currentColor" stroke-width="1.75" stroke-linecap="round" stroke-linejoin="round" fill="none" aria-hidden="true">${icons[n]}</svg>`;
const btn = (action, label, i, css = '', d = 23) =>
  `<button class="icon ${css}" aria-label="${label}" data-act="${action}">${icon(i, d)}</button>`;
const logo =
  '<a href="#home" class="brand" aria-label="AS trends home"><b>AS</b> trends</a>';
const categories = ['Shirts', 'T-Shirts', 'Jeans', 'Jackets'];
const slides = [
  [
    'summer',
    'New collection',
    'Summer<br>Essentials',
    'Relaxed fits and lightweight layers for warmer days.',
    'Shop Now',
    'shop',
  ],
  [
    'alt0',
    'Just in',
    'The Linen<br>Edit',
    'Easy, breathable shirts for the season ahead.',
    'Shop Shirts',
    'Shirts',
  ],
  [
    'alt1',
    'Off duty',
    'Everyday<br>Tees',
    'Soft cotton and oversized fits in earthy tones.',
    'Shop T-Shirts',
    'T-Shirts',
  ],
];
let data = { products: [], orders: [], user: null },
  bag = [],
  saved = [],
  slide = 0,
  sort = '',
  query = '',
  panel = '',
  timer,
  active,
  fromCheckout = false,
  ready = false;
const page = () => location.hash.slice(1) || 'home';
const item = (id) => data.products.find((x) => x.id === Number(id));
const sizes = (p) =>
  p.category === 'Jeans'
    ? ['28', '30', '32', '34', '36', '38']
    : ['S', 'M', 'L', 'XL', 'XXL'];
const photo = (p) =>
  `<img src="/product-image/${p.id}" alt="${safe(p.name)} in ${safe(p.color)}">`;
const price = (p) =>
  `<strong>${money(p.price)}</strong> ${p.mrp ? `<s>${money(p.mrp)}</s>` : ''}`;
const count = () => bag.reduce((a, x) => a + x.qty, 0);
const subtotal = () => bag.reduce((a, x) => a + item(x.id).price * x.qty, 0);
const shipping = () => (subtotal() >= 1499 ? 0 : 99);
function toast(message) {
  clearTimeout(timer);
  $('#toast').textContent = message;
  $('#toast').classList.add('show');
  timer = setTimeout(() => $('#toast').classList.remove('show'), 2600);
}
async function api(path, body) {
  const response = await fetch(
    '/api/' + path,
    body
      ? {
          method: 'POST',
          headers: { 'Content-Type': 'application/json', 'X-Store': 'as' },
          body: JSON.stringify(body),
        }
      : { cache: 'no-store' },
  );
  const result = await response
    .json()
    .catch(() => ({ error: 'Could not load the store. Try again.' }));
  if (!response.ok || result.error)
    throw Error(result.error || 'Please try again.');
  return result;
}
function merge(a, b) {
  const items = a.map((x) => ({ ...x }));
  for (const x of b) {
    const row = items.find((y) => x.id === y.id && x.size === y.size);
    if (row) row.qty = Math.min(10, row.qty + x.qty);
    else items.push({ ...x });
  }
  return items;
}
async function load() {
  data = await api('state');
  if (data.user) {
    bag = data.bag;
    saved = data.saved;
  } else {
    bag = [];
    saved = [];
    try {
      const guest = JSON.parse(localStorage.getItem('as-guest'));
      if (guest) {
        bag = guest.bag.filter(
          (x) =>
            item(x.id) &&
            sizes(item(x.id)).includes(x.size) &&
            Number.isInteger(x.qty) &&
            x.qty > 0 &&
            x.qty <= 10,
        );
        saved = guest.saved.filter((i) => item(i));
      }
    } catch {}
  }
  ready = true;
}
let saving = false;
async function save(nextBag, nextSaved) {
  if (saving) throw Error('Please wait while your bag updates.');
  saving = true;
  try {
    const payload = { bag: nextBag, saved: nextSaved };
    if (data.user) await api('shopping', payload);
    else localStorage.setItem('as-guest', JSON.stringify(payload));
    bag = nextBag;
    saved = nextSaved;
    header();
  } finally {
    saving = false;
  }
}
function header() {
  const p = page();
  $('#top').innerHTML =
    `<div class="announcement">${icon('Truck', 17)} Free shipping on orders of ₹1,499 and above</div>
  <header class="wrap">${btn('menu', 'Open menu', 'Menu', 'mobile')}${logo}
  <nav>
    <a class="${p === 'home' ? 'active' : ''}" href="#home">Home</a>
    <div class="dropdown"><button data-act="dropdown" aria-expanded="false" class="${categories.includes(p) || p === 'shop' ? 'active' : ''}">Shop ${icon('ChevronDown', 15)}</button>
      <div class="choices"><a href="#shop">Shop All</a>${categories.map((c) => `<a href="#${c}">${c}</a>`).join('')}</div>
    </div>
    <a class="${p === 'new' ? 'active' : ''}" href="#new">New Arrivals</a>
    <a class="sale ${p === 'sale' ? 'active' : ''}" href="#sale">Sale</a>
  </nav>
  <div class="tools">
    ${btn('search', 'Search products', 'Search')}
    <a class="icon person" href="#${data.user ? 'account' : 'login'}" aria-label="${data.user ? 'My account' : 'Login or sign up'}">${icon('UserRound')}${data.user ? '<i></i>' : ''}</a>
    <a class="icon" href="#saved" aria-label="Wishlist">${icon('Heart')}${saved.length ? '<i></i>' : ''}</a>
    <button class="icon" data-act="bag" aria-label="Shopping bag, ${count()} items">${icon('ShoppingBag')}<span class="count">${count()}</span></button>
  </div></header>`;
}
function banner() {
  const [img, tag, title, desc, cta, link] = slides[slide];
  return `<section class="hero h${slide}" aria-label="Featured collections">
    <img class="cover" src="/static/images/${img}.webp" alt="">
    <div class="copy">
      <span class="kicker">${tag}</span>
      <h1>${title}</h1><p>${desc}</p>
      <a class="primary" href="#${link}">${cta}</a>
    </div>
    <div class="dots">${slides.map((s, i) => `<button data-act="slide:${i}" aria-label="${s[1]}" aria-pressed="${i === slide}"></button>`).join('')}</div>
    <div class="arrows">${btn('prev', 'Previous collection', 'ChevronLeft', '', 20)}${btn('next', 'Next collection', 'ChevronRight', '', 20)}</div>
  </section>`;
}
function heading(title, link) {
  return `<div class="sectionTitle"><h2>${title}</h2><a class="under" href="#${link}">View all</a></div>`;
}
function heart(id) {
  const on = saved.includes(id);
  return btn(
    'heart:' + id,
    on ? 'Remove from wishlist' : 'Save to wishlist',
    'Heart',
    'save ' + (on ? 'liked' : ''),
    20,
  );
}
function cards(list) {
  if (!list.length)
    return empty(
      page() === 'saved' ? 'Your wishlist is empty' : 'No matching products',
      page() === 'saved'
        ? 'Use the heart to save pieces you like.'
        : 'Try another name, colour or category.',
    );
  return `<div class="grid">${list
    .map(
      (p) => `<article>
    <button class="product" data-act="detail:${p.id}">
    <span class="image">${photo(p)}${p.mrp ? '<small>Sale</small>' : p.new ? '<small>New</small>' : ''}</span>
    <b>${p.name}</b><span class="muted">${p.color}</span><span>${price(p)}</span>
    </button>${heart(p.id)}</article>`,
    )
    .join('')}</div>`;
}
function home() {
  return (
    banner() +
    `<div class="wrap sections">${heading('Shop by Category', 'shop')}
  <div class="grid cats">${categories.map((c, i) => `<a href="#${c}">${photo(item(i))}<h3>${c}</h3></a>`).join('')}</div>
  ${heading('New Arrivals', 'new')}${cards(data.products.filter((p) => p.new).slice(0, 4))}</div>`
  );
}
function empty(title, desc) {
  return `<div class="empty"><h3>${title}</h3><p>${desc}</p><a class="primary" href="#shop">Shop All</a></div>`;
}
function matches(p) {
  return query
    .trim()
    .toLowerCase()
    .split(/\s+/)
    .every((word) =>
      [p.name, p.category, p.color, p.detail]
        .join(' ')
        .toLowerCase()
        .includes(word),
    );
}
function catalog(p) {
  const title =
    {
      shop: 'Shop All',
      sale: 'Sale',
      new: 'New Arrivals',
      saved: 'Wishlist',
      results: 'Search results',
    }[p] || p;
  let list = data.products.filter(
    (x) =>
      p === 'shop' ||
      (p === 'sale' && x.mrp) ||
      (p === 'new' && x.new) ||
      (p === 'saved' && saved.includes(x.id)) ||
      (p === 'results' && matches(x)) ||
      p === x.category,
  );
  if (sort)
    list.sort((a, b) => (sort === 'low' ? 1 : -1) * (a.price - b.price));
  return `<div class="wrap page"><h1>${safe(title)}</h1>
  ${p === 'results' ? `<button class="under" data-act="search">Search for “${safe(query)}”</button>` : ''}
  <div class="filter"><div>${['shop', ...categories].map((c) => `<a href="#${c}" class="${p === c ? 'chosen' : ''}">${c === 'shop' ? 'All' : c}</a>`).join('')}</div>
  <label class="sort"><select aria-label="Sort products" id="sort"><option value="">Sort by</option><option ${sort === 'low' ? 'selected' : ''} value="low">Price low to high</option><option ${sort === 'high' ? 'selected' : ''} value="high">Price high to low</option></select>${icon('ChevronDown', 16)}</label></div>
  ${cards(list)}</div>`;
}
function openPanel(type, content) {
  panel = type;
  modal.className = type;
  modal.innerHTML = btn('close', 'Close', 'X', 'close') + content;
  if (!modal.open) modal.showModal();
  modal.scrollTop = 0;
}
function detail(id) {
  active = item(id);
  const p = active;
  openPanel(
    'detail',
    `<div class="productView">${photo(p)}<div class="info"><p>${p.category}</p><h2>${p.name}</h2><h3>${price(p)}</h3><p>${p.detail}</p><b>${p.color}</b>
  <form id="add"><fieldset><legend>Choose size ${p.category === 'Jeans' ? '(waist in inches)' : ''}</legend><div class="sizes">${sizes(
    p,
  )
    .map(
      (s) =>
        `<label><input type="radio" name="size" value="${s}" required><span>${s}</span></label>`,
    )
    .join('')}</div></fieldset>
  <div class="row"><button class="primary">Add to Bag</button>${heart(p.id).replace('<button ', '<button type="button" ')}</div><div class="error" role="alert"></div>
  </form><p class="small">${icon('Banknote', 18)} Cash on delivery available</p></div></div>`,
  );
}
function line(x, i, edit) {
  const p = item(x.id);
  return `<div class="line">${photo(p)}<div><b>${safe(x.name || p.name)}</b><p>Size ${x.size} · ${p.color}${edit ? '' : ' · Qty ' + x.qty}</p>
    ${edit ? `<div class="quantity">${btn('minus:' + i, 'Decrease quantity', 'Minus', '', 14)}${x.qty}${btn('plus:' + i, 'Increase quantity', 'Plus', '', 14)}</div>` : ''}</div>
    <div><b>${money((x.price || p.price) * x.qty)}</b>${edit ? btn('remove:' + i, 'Remove ' + p.name, 'Trash2', '', 18) : ''}</div></div>`;
}
function totals() {
  return `<div class="totals"><div>Subtotal <span>${money(subtotal())}</span></div><div>Shipping <span>${shipping() ? money(shipping()) : 'Free'}</span></div><div>Total <span>${money(subtotal() + shipping())}</span></div></div>`;
}
function showBag() {
  openPanel(
    'drawer',
    `<h2>Shopping Bag (${count()})</h2>${
      bag.length
        ? `<p class="small">${icon('Truck', 18)} ${shipping() ? 'Add ' + money(1499 - subtotal()) + ' more for free shipping.' : 'Your order ships free.'}</p>
  ${bag.map((x, i) => line(x, i, true)).join('')}${totals()}<button data-act="checkout" class="primary full">Checkout</button>
  <button class="quiet" data-act="close">Continue shopping</button>`
        : empty('Your bag is empty', 'Add an item to start your order.')
    }`,
  );
}

function field(name, label, extra = '', type = 'text', value = '') {
  return `<label class="field">${label}<input type="${type}" name="${name}" value="${safe(value)}" required ${extra}></label>`;
}
function auth(signup) {
  return `<section class="auth"><div class="visual"></div><form id="${signup ? 'signup' : 'login'}">
    <h1>${signup ? 'Create account' : 'Welcome back'}</h1>
    <p>${fromCheckout ? 'Sign in or create an account to complete checkout.' : signup ? 'Save your favourites and track your orders.' : 'Log in to your AS trends account.'}</p>
    ${signup ? field('name', 'Full name', 'autocomplete="name" minlength="2" maxlength="60"') : ''}
    ${field('email', 'Email address', 'autocomplete="email" maxlength="254"', 'email')}
    <div class="password">${field('password', 'Password', 'minlength="8" maxlength="128" placeholder="At least 8 characters" autocomplete="' + (signup ? 'new' : 'current') + '-password"', 'password')}${btn('reveal', 'Show password', 'Eye', '', 19).replace('<button ', '<button type="button" ')}</div>
    <div class="error" role="alert"></div><button class="primary full">${signup ? 'Sign up' : 'Log in'}</button>
    <p>${signup ? 'Already registered? <a class="under" href="#login">Log in</a>' : 'New to AS trends? <a class="under" href="#signup">Sign up</a>'}</p>
  </form></section>`;
}
function checkout() {
  if (!bag.length)
    return empty('Your bag is empty', 'Choose an item before checkout.');
  return `<div class="wrap page"><h1>Checkout</h1><div class="checkout">
  <form id="order"><h3>Delivery details</h3>
  ${field('name', 'Full name', 'minlength="2" maxlength="60" autocomplete="name"', 'text', data.user.name)}
  ${field('phone', 'Mobile number', 'inputmode="numeric" pattern="[6-9][0-9]{9}" maxlength="10" placeholder="10-digit Indian mobile number"', 'tel')}
  ${field('street', 'House number and street', 'minlength="5" maxlength="180" autocomplete="street-address"')}
  <div class="row">${field('city', 'City', 'minlength="2" maxlength="60"')}${field('state', 'State or union territory', 'minlength="2" maxlength="60"')}</div>
  ${field('pincode', 'PIN code', 'inputmode="numeric" pattern="[1-9][0-9]{5}" maxlength="6" autocomplete="postal-code"')}
  <h3>Cash on delivery</h3><p>This demo saves your order. No payment or shipment will be made. Use sample delivery details.</p>
  <div class="error" role="alert"></div>
  <button class="primary full">Place order · ${money(subtotal() + shipping())}</button></form>
  <aside><div class="sectionTitle"><h3>Order summary</h3><button class="under" data-act="bag">Edit bag</button></div>${bag.map((x, i) => line(x, i, false)).join('')}${totals()}</aside></div></div>`;
}
function account() {
  return `<div class="wrap page account"><div class="sectionTitle"><h1>My account</h1><button class="under" data-act="logout">Log out</button></div>
  <b>${safe(data.user.name)}</b><p>${safe(data.user.email)}</p><h2>My orders</h2>
  ${
    data.orders
      .map(
        (
          o,
        ) => `<details><summary>${o.id} · ${new Date(o.created * 1000).toLocaleDateString('en-IN')} · ${o.status} · ${money(o.total)}</summary>
  ${o.items.map((x, i) => line(x, i, false)).join('')}<p>Cash on delivery · Total including shipping ${money(o.total)}</p>
  <p>${safe([o.address.name, o.address.street, o.address.city, o.address.state, o.address.pincode].join(', '))}</p>
  ${o.status === 'Placed' ? `<button class="under" data-act="cancel:${o.id}">Cancel order</button>` : ''}</details>`,
      )
      .join('') ||
    empty('No orders yet', 'You’ll find your order history here.')
  }</div>`;
}
function render() {
  if (!ready) return;
  modal.close();
  let p = page();
  if ((p === 'account' || p === 'checkout') && !data.user) {
    fromCheckout = p === 'checkout';
    p = 'login';
  }
  if (data.user && ['login', 'signup'].includes(p)) p = 'account';
  if (!['login', 'signup'].includes(p)) fromCheckout = false;
  header();
  main.innerHTML =
    p === 'home'
      ? home()
      : p === 'account'
        ? account()
        : p === 'checkout'
          ? checkout()
          : ['login', 'signup'].includes(p)
            ? auth(p === 'signup')
            : catalog(
                [...categories, 'saved', 'results', 'new', 'sale'].includes(p)
                  ? p
                  : 'shop',
              );
  $('footer').innerHTML =
    `${logo}<a href="#shop">Shop all</a><a href="#saved">Wishlist</a><a href="#account">My account</a><span>© AS trends 2026</span>`;
}
function go(p) {
  modal.close();
  if (page() === p) {
    render();
    scrollTo(0, 0);
  } else location.hash = p;
}
window.addEventListener('hashchange', () => {
  render();
  scrollTo(0, 0);
});
modal.addEventListener('click', (e) => {
  if (e.target === modal && e.clientX < modal.getBoundingClientRect().left)
    modal.close();
});
document.addEventListener('keydown', (e) => {
  if (e.key === 'Escape') $('.dropdown')?.classList.remove('open');
});
function suggestions() {
  const list = data.products.filter(matches);
  $('#suggest').innerHTML =
    `<h3>${query ? 'Matching products' : 'Explore the collection'}</h3>` +
    (list
      .map(
        (p) =>
          `<button class="line" data-act="detail:${p.id}">${photo(p)}<div>${p.name}<p>${p.color}</p></div>${money(p.price)}</button>`,
      )
      .join('') || '<p>No results. Try another colour or style.</p>');
}
document.addEventListener('input', (e) => {
  if (e.target.name === 'query') {
    query = e.target.value;
    suggestions();
  }
});
document.addEventListener('change', (e) => {
  if (e.target.id === 'sort') {
    sort = e.target.value;
    render();
  }
});
document.addEventListener('click', async (e) => {
  const target = e.target.closest('[data-act]');
  if (!e.target.closest('.dropdown button')) {
    $('.dropdown')?.classList.remove('open');
    $('.dropdown button')?.setAttribute('aria-expanded', false);
  }
  const anchor = e.target.closest('a');
  if (anchor) {
    modal.close();
    if (anchor.hash === '#' + page()) {
      render();
      scrollTo(0, 0);
    }
  }
  if (!target) return;
  const [a, v] = target.dataset.act.split(':'),
    i = Number(v);
  try {
    if (a === 'close') modal.close();
    if (a === 'dropdown')
      target.setAttribute(
        'aria-expanded',
        $('.dropdown').classList.toggle('open'),
      );
    if (a === 'menu')
      openPanel(
        'drawer menu',
        `${logo}<a href="#home">Home</a><a href="#shop">Shop All</a>${categories.map((c) => `<a href="#${c}">${c}</a>`).join('')}<a href="#new">New Arrivals</a><a href="#sale" class="sale">Sale</a><a href="#account">${data.user ? 'My account' : 'Log in / Sign up'}</a>`,
      );
    if (['slide', 'prev', 'next'].includes(a)) {
      slide = a === 'slide' ? i : (slide + (a === 'prev' ? 2 : 1)) % 3;
      $('.hero').outerHTML = banner();
    }
    if (a === 'search') {
      if (page() !== 'results') query = '';
      openPanel(
        'drawer',
        `<h2>Search</h2><form id="search"><input name="query" type="search" placeholder="Search by style or colour" aria-label="Search products" maxlength="80" value="${safe(query)}"><button class="icon" aria-label="Submit search">${icon('Search')}</button></form><div id="suggest"></div>`,
      );
      $('input[name=query]').focus();
      suggestions();
    }
    if (a === 'detail') detail(i);
    if (a === 'heart') {
      const liked = saved.includes(i);
      await save(bag, liked ? saved.filter((n) => n !== i) : [...saved, i]);
      if (page() === 'saved') main.innerHTML = catalog('saved');
      document
        .querySelectorAll('[data-act="heart:' + i + '"]')
        .forEach(
          (b) =>
            (b.outerHTML = heart(i).replace(
              '<button ',
              '<button type="button" ',
            )),
        );
    }
    if (a === 'bag') showBag();
    if (['plus', 'minus', 'remove'].includes(a)) {
      const next = bag.map((x) => ({ ...x }));
      if (a === 'remove' || (a === 'minus' && next[i].qty === 1))
        next.splice(i, 1);
      else next[i].qty += a === 'plus' ? 1 : -1;
      if (next.some((x) => x.qty > 10)) throw Error('Maximum 10 per size.');
      await save(next, saved);
      if (page() === 'checkout') main.innerHTML = checkout();
      showBag();
    }
    if (a === 'checkout') {
      fromCheckout = true;
      go(data.user ? 'checkout' : 'login');
    }
    if (a === 'reveal') {
      const input = $('input[name=password]'),
        show = input.type === 'password';
      input.type = show ? 'text' : 'password';
      target.innerHTML = icon(show ? 'EyeOff' : 'Eye', 19);
      target.setAttribute(
        'aria-label',
        show ? 'Hide password' : 'Show password',
      );
    }
    if (a === 'logout') {
      await api('logout', {});
      await load();
      go('home');
    }
    if (a === 'cancel')
      openPanel(
        'confirm',
        `<h2>Cancel this order?</h2><p>Order ${safe(v)} will be marked as cancelled.</p><button class="primary full" data-act="confirm:${safe(v)}">Cancel order</button><button class="quiet" data-act="close">Keep order</button>`,
      );
    if (a === 'confirm') {
      await api('cancel', { id: v });
      await load();
      render();
      toast('Order cancelled');
    }
  } catch (err) {
    if (modal.open) {
      let msg = modal.querySelector('.error');
      if (!msg) {
        msg = document.createElement('p');
        msg.className = 'error';
        modal.prepend(msg);
      }
      msg.textContent = err.message;
    } else toast(err.message);
  }
});
document.addEventListener('submit', async (e) => {
  e.preventDefault();
  const form = e.target,
    values = Object.fromEntries(new FormData(form)),
    kind = form.id;
  const button = e.submitter;
  if (button) button.disabled = true;
  try {
    if (kind === 'search') {
      query = values.query;
      go('results');
    }
    if (kind === 'add') {
      if (
        bag.some(
          (x) => x.id === active.id && x.size === values.size && x.qty === 10,
        )
      )
        throw Error('Maximum 10 per size.');
      await save(
        merge(bag, [{ id: active.id, size: values.size, qty: 1 }]),
        saved,
      );
      showBag();
    }
    if (kind === 'login' || kind === 'signup') {
      const guest = { bag, saved };
      await api(kind, values);
      await load();
      if (!data.user) throw Error('Enable cookies to log in.');
      if (guest.bag.length || guest.saved.length) {
        await save(merge(bag, guest.bag), [
          ...new Set([...saved, ...guest.saved]),
        ]);
        localStorage.removeItem('as-guest');
      }
      go(fromCheckout ? 'checkout' : 'account');
    }
    if (kind === 'order') {
      const result = await api('order', { ...values, bag });
      await load();
      history.replaceState(null, '', '#account');
      render();
      scrollTo(0, 0);
      openPanel(
        'confirm',
        `${icon('Check', 36)}<h2>Order placed</h2><p>Your demo order ${safe(result.id)} has been saved. You can check it in My orders.</p><button class="primary full" data-act="close">View my orders</button>`,
      );
    }
  } catch (err) {
    const msg = form.querySelector('.error');
    if (msg) msg.textContent = err.message;
    else toast(err.message);
  } finally {
    if (button) button.disabled = false;
  }
});
load()
  .then(render)
  .catch(() => {
    main.innerHTML =
      '<div class="empty"><h2>Couldn’t load the store</h2><p>Check your connection, then try again.</p><a class="under" href="/">Reload store</a></div>';
  });
