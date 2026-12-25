const app = document.querySelector('#app');
const logout = document.querySelector('#logout');
const esc = (x) => String(x ?? '').replace(/[&<>"']/g, c => ({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c]));
const money = n => '₹' + Number(n).toLocaleString('en-IN');
async function api(path, body) {
  const response = await fetch('/admin-api/' + path, body ? {method:'POST',headers:{'Content-Type':'application/json','X-Store':'as'},body:JSON.stringify(body)} : {cache:'no-store'});
  const result = await response.json().catch(() => ({}));
  if (!response.ok) throw Error(result.error || 'Please try again.');
  return result;
}
function login(error='') {
  logout.hidden = true;
  app.innerHTML = `<form class="login" id="login"><h1>Admin login</h1><p class="muted">Sign in to manage AS trends.</p><p class="error">${esc(error)}</p><label for="username">Username</label><input id="username" name="username" autocomplete="username" minlength="3" required><label for="password">Password</label><input id="password" name="password" type="password" autocomplete="current-password" required><button style="margin-top:20px">Sign in</button></form>`;
}
function dashboard(data) {
  logout.hidden = false;
  app.innerHTML = `<div class="title"><div><h1>Dashboard</h1><span class="muted">${data.orders.length} orders · ${data.products.length} products</span></div></div>
  <div class="grid"><section class="card"><h2>Orders</h2>${data.orders.length ? data.orders.map(o => `<article class="order"><div class="order-head"><div><h3>${esc(o.id)} · ${money(o.total)}</h3><p>${esc(o.customer)} · ${esc(o.email)} · ${new Date(o.created*1000).toLocaleString()}</p><p>${esc([o.address.name,o.address.street,o.address.city,o.address.state,o.address.pincode].join(', '))}</p></div><select aria-label="Status for ${esc(o.id)}" data-order="${esc(o.id)}"><option${o.status==='Placed'?' selected':''}>Placed</option><option${o.status==='Shipped'?' selected':''}>Shipped</option><option${o.status==='Delivered'?' selected':''}>Delivered</option><option${o.status==='Cancelled'?' selected':''}>Cancelled</option></select></div>${o.items.map(i=>`<div class="item">${esc(i.name)} · ${esc(i.size)} × ${i.qty} · ${money(i.price*i.qty)}</div>`).join('')}</article>`).join('') : '<p class="empty">No orders yet.</p>'}</section>
  <section class="card"><h2>Products</h2><form id="create-product" class="product-card"><h3>Add a product</h3><div class="row"><div><label>Price (₹)</label><input name="price" type="number" min="1" max="1000000" required></div><div><label>MRP (optional)</label><input name="mrp" type="number" min="1" max="1000000"></div></div><label>Category</label><select name="category" required><option value="">Choose category</option><option>Shirts</option><option>T-Shirts</option><option>Jeans</option><option>Jackets</option></select><label>Product name</label><input name="name" maxlength="100" required><label>Color</label><input name="color" maxlength="60" required><label>Description</label><textarea name="detail" minlength="8" maxlength="500" required></textarea><button class="save">Add product</button></form><div class="product-list">${data.products.map(p=>`<form class="product-card" data-product="${p.id}"><h3>${esc(p.name)}</h3><div class="row"><div><label>Price (₹)</label><input name="price" type="number" min="1" max="1000000" value="${p.price}" required></div><div><label>Category</label><input name="category" maxlength="40" value="${esc(p.category)}" required></div></div><label>Product name</label><input name="name" maxlength="100" value="${esc(p.name)}" required><label>Color</label><input name="color" maxlength="60" value="${esc(p.color)}" required><label>Description</label><textarea name="detail" minlength="8" maxlength="500" required>${esc(p.detail)}</textarea><button class="save">Save product</button></form>`).join('')}</div></section></div>`;
  document.querySelectorAll('[data-order]').forEach(el => el.addEventListener('change', async () => {
    try { await api('order-status',{id:el.dataset.order,status:el.value}); }
    catch (e) { alert(e.message); refresh(); }
  }));
}
async function refresh() {
  try { dashboard(await api('state')); }
  catch (e) { if (e.message === 'Please log in again.') login(); else app.innerHTML = `<p class="error">${esc(e.message)}</p>`; }
}
app.addEventListener('submit', async e => {
  e.preventDefault();
  const form=e.target, button=form.querySelector('button'); button.disabled=true;
  try {
    const values=Object.fromEntries(new FormData(form));
    if(form.id==='login'){await api('login',values); await refresh();}
    else if (form.id === 'create-product') { await api('product',{...values,action:'create',price:Number(values.price),mrp:values.mrp ? Number(values.mrp) : null}); await refresh(); }
    else {await api('product',{...values,id:Number(form.dataset.product),price:Number(values.price)}); await refresh();}
  } catch(error) {
    if(form.id==='login') login(error.message); else alert(error.message);
  } finally { button.disabled=false; }
});
logout.addEventListener('click', async()=>{try{await api('logout',{});}finally{login();}});
refresh();
