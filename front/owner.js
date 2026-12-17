const OWNER_API_BASE = "https://akdova-backend.onrender.com";

const navButtons = document.querySelectorAll(".nav-link[data-tab]");
const tabSections = document.querySelectorAll(".tab-content");

// Add Item DOM
const addItemForm = document.getElementById("addItemForm");

// Edit Item DOM
const ownerItemsListEl = document.getElementById("ownerItemsList");
const editEmptyStateEl = document.getElementById("editEmptyState");
const editEditorWrapEl = document.getElementById("editEditorWrap");
const editPreviewImagesEl = document.getElementById("editPreviewImages");
const editItemForm = document.getElementById("editItemForm");
const editItemIdInput = document.getElementById("editItemId");
const editProductNameInput = document.getElementById("editProductName");
const editRealPriceInput = document.getElementById("editRealPrice");
const editDiscountInput = document.getElementById("editDiscount");
const editStockInput = document.getElementById("editStock");
const editSizesInput = document.getElementById("editSizes");
const editAboutProductInput = document.getElementById("editAboutProduct");
const deleteItemBtn = document.getElementById("deleteItemBtn");

// Orders & Users DOM
const ownerOrdersListEl = document.getElementById("ownerOrdersList");
const ownerUsersListEl = document.getElementById("ownerUsersList");

let ownerItemsCache = [];
let selectedEditItemId = null;

function formatMoney(val) {
  return `₹${Number(val || 0).toLocaleString("en-IN")}`;
}

function activateOwnerTab(tabId) {
  navButtons.forEach((btn) => btn.classList.toggle("active", btn.dataset.tab === tabId));
  tabSections.forEach((sec) => sec.classList.toggle("active", sec.id === tabId));

  if (tabId === "edit-item") {
    loadOwnerItems();
  } else if (tabId === "order") {
    loadOwnerOrders();
  } else if (tabId === "users") {
    loadOwnerUsers();
  }
}

navButtons.forEach((btn) => {
  btn.addEventListener("click", () => activateOwnerTab(btn.dataset.tab));
});

// 1. Add Item
addItemForm.addEventListener("submit", async (e) => {
  e.preventDefault();
  const formData = new FormData(addItemForm);

  try {
    const res = await fetch(`${OWNER_API_BASE}/api/items`, {
      method: "POST",
      body: formData,
    });
    const data = await res.json();
    if (!res.ok) throw new Error(data.message || "Item save nahi ho paya.");

    alert(`Item #${data.item_id} save ho gaya!`);
    addItemForm.reset();
    await loadOwnerItems();
  } catch (err) {
    alert(err.message);
  }
});

// 2. Edit Item (View Images + Edit Info Only + Delete)
async function loadOwnerItems() {
  ownerItemsListEl.innerHTML = `<p class="muted-note">Items load ho rahe hain...</p>`;

  try {
    const res = await fetch(`${OWNER_API_BASE}/api/items`);
    const data = await res.json();
    if (!res.ok) throw new Error(data.message || "Items fetch error");

    ownerItemsCache = data.items || [];
    if (!ownerItemsCache.length) {
      ownerItemsListEl.innerHTML = `<p class="muted-note">Koi item upload nahi hua hai.</p>`;
      editEditorWrapEl.style.display = "none";
      editEmptyStateEl.style.display = "block";
      return;
    }

    ownerItemsListEl.innerHTML = ownerItemsCache
      .map(
        (item) => `
          <div class="owner-item-row ${Number(item.item_id) === Number(selectedEditItemId) ? "selected" : ""}" data-id="${item.item_id}">
            <img src="${item.main_img || "image.png"}" alt="${item.product_name}" />
            <div>
              <strong>#${item.item_id} — ${item.product_name}</strong>
              <div class="muted-note">Price: ${formatMoney(item.real_price)} | Disc: ${item.discount}% | Stock: ${item.available_stock}</div>
            </div>
          </div>
        `
      )
      .join("");

    ownerItemsListEl.querySelectorAll(".owner-item-row").forEach((row) => {
      row.addEventListener("click", () => {
        const id = Number(row.dataset.id);
        const item = ownerItemsCache.find((p) => Number(p.item_id) === id);
        if (item) selectItemForInfoEdit(item);
      });
    });

    if (selectedEditItemId) {
      const stillExists = ownerItemsCache.find(
        (p) => Number(p.item_id) === Number(selectedEditItemId)
      );
      if (stillExists) selectItemForInfoEdit(stillExists);
    }
  } catch (err) {
    ownerItemsListEl.innerHTML = `<p class="muted-note">${err.message}</p>`;
  }
}

function selectItemForInfoEdit(item) {
  selectedEditItemId = item.item_id;
  editEmptyStateEl.style.display = "none";
  editEditorWrapEl.style.display = "block";

  ownerItemsListEl.querySelectorAll(".owner-item-row").forEach((row) => {
    row.classList.toggle("selected", Number(row.dataset.id) === Number(item.item_id));
  });

  // Images preview (sirf dekhne ke liye, edit/replace nahi)
  const imgs = [];
  if (item.main_img) imgs.push({ url: item.main_img, tag: "Main" });
  (item.other_images || []).forEach((img, idx) => {
    imgs.push({ url: img.url, tag: `Other ${idx + 1}` });
  });

  editPreviewImagesEl.innerHTML = imgs.length
    ? imgs
        .map(
          (im) => `
            <div class="preview-img-box">
              <img src="${im.url}" alt="${item.product_name}" />
              <span>${im.tag}</span>
            </div>
          `
        )
        .join("")
    : `<p class="muted-note">No image found.</p>`;

  // Sirf item ki information form mein bharo
  editItemIdInput.value = item.item_id;
  editProductNameInput.value = item.product_name || "";
  editRealPriceInput.value = item.real_price ?? 0;
  editDiscountInput.value = item.discount ?? 0;
  editStockInput.value = item.available_stock ?? 0;
  editSizesInput.value = (item.available_sizes || []).join(", ");
  editAboutProductInput.value = item.about_product || "";
}

editItemForm.addEventListener("submit", async (e) => {
  e.preventDefault();
  const itemId = Number(editItemIdInput.value);
  if (!itemId) return;

  try {
    const res = await fetch(`${OWNER_API_BASE}/api/items/${itemId}`, {
      method: "PUT",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({
        product_name: editProductNameInput.value.trim(),
        real_price: Number(editRealPriceInput.value),
        discount: Number(editDiscountInput.value || 0),
        available_stock: Number(editStockInput.value),
        available_sizes: editSizesInput.value.trim(),
        about_product: editAboutProductInput.value.trim(),
      }),
    });

    const data = await res.json();
    if (!res.ok) throw new Error(data.message || "Update failed");

    alert("Item information update ho gayi!");
    await loadOwnerItems();
  } catch (err) {
    alert(err.message);
  }
});

deleteItemBtn.addEventListener("click", async () => {
  const itemId = Number(editItemIdInput.value);
  if (!itemId) return;

  const ok = confirm(`Kya tum Item #${itemId} ko permanently delete karna chahte ho?`);
  if (!ok) return;

  try {
    const res = await fetch(`${OWNER_API_BASE}/api/items/${itemId}`, {
      method: "DELETE",
    });
    const data = await res.json();
    if (!res.ok) throw new Error(data.message || "Delete failed");

    alert("Item delete ho gaya!");
    selectedEditItemId = null;
    editEditorWrapEl.style.display = "none";
    editEmptyStateEl.style.display = "block";
    await loadOwnerItems();
  } catch (err) {
    alert(err.message);
  }
});

// 3. Orders Tab
async function loadOwnerOrders() {
  ownerOrdersListEl.innerHTML = `<p class="muted-note">Orders load ho rahe hain...</p>`;

  try {
    const res = await fetch(`${OWNER_API_BASE}/api/orders`);
    const data = await res.json();
    if (!res.ok) throw new Error(data.message || "Orders load error");

    const orders = data.orders || [];
    if (!orders.length) {
      ownerOrdersListEl.innerHTML = `<div class="card"><p>Abhi tak koi order nahi aaya hai.</p></div>`;
      return;
    }

    ownerOrdersListEl.innerHTML = orders
      .map(
        (ord) => `
          <div class="order-box">
            <div class="order-top">
              <div>
                <strong>Order #${ord.order_id}</strong> — Total: <strong>${formatMoney(ord.total_amount)}</strong>
              </div>
              <div>
                <select class="order-status-select" data-order-id="${ord.order_id}">
                  ${["Placed", "Confirmed", "Shipped", "Delivered", "Cancelled"]
                    .map(
                      (st) =>
                        `<option value="${st}" ${ord.order_status === st ? "selected" : ""}>${st}</option>`
                    )
                    .join("")}
                </select>
              </div>
            </div>

            <div class="order-grid">
              <div>
                <div><strong>Account User:</strong> ${ord.account_username || "-"} (${ord.mobile_no})</div>
                <div><strong>Receiver Name:</strong> ${ord.customer_name}</div>
                <div><strong>Delivery Phone:</strong> ${ord.delivery_phone}</div>
              </div>
              <div>
                <div><strong>Address:</strong> ${ord.delivery_address}</div>
                <div><strong>City / Pincode:</strong> ${ord.city} - ${ord.pincode}</div>
              </div>
            </div>

            <ul class="order-items-ul">
              ${(ord.items || [])
                .map(
                  (it) =>
                    `<li><strong>${it.product_name}</strong> | Size: ${it.selected_size} | Qty: ${it.quantity} | Price: ${formatMoney(it.unit_price)} | Line Total: ${formatMoney(it.line_total)}</li>`
                )
                .join("")}
            </ul>
          </div>
        `
      )
      .join("");

    ownerOrdersListEl.querySelectorAll(".order-status-select").forEach((sel) => {
      sel.addEventListener("change", async () => {
        const orderId = sel.dataset.orderId;
        const newStatus = sel.value;
        const resUpd = await fetch(`${OWNER_API_BASE}/api/orders/${orderId}/status`, {
          method: "PATCH",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({ order_status: newStatus }),
        });
        const dataUpd = await resUpd.json();
        if (!resUpd.ok) {
          alert(dataUpd.message || "Status update nahi ho paya.");
        } else {
          alert(`Order #${orderId} status updated to ${newStatus}`);
        }
      });
    });
  } catch (err) {
    ownerOrdersListEl.innerHTML = `<div class="card"><p>${err.message}</p></div>`;
  }
}

// 4. Users Tab
async function loadOwnerUsers() {
  ownerUsersListEl.innerHTML = `<p class="muted-note">Users load ho rahe hain...</p>`;

  try {
    const res = await fetch(`${OWNER_API_BASE}/api/auth/users`);
    const rawText = await res.text();

    let data;
    try {
      data = JSON.parse(rawText);
    } catch {
      throw new Error(`Server ne JSON nahi bheja (Status ${res.status}): ${rawText.slice(0, 120)}`);
    }

    if (!res.ok) {
      throw new Error(data.message || `Users load error (Status ${res.status})`);
    }

    const users = data.users || [];
    if (!users.length) {
      ownerUsersListEl.innerHTML = `<div class="card"><p>Abhi tak koi user register nahi hua hai.</p></div>`;
      return;
    }

    ownerUsersListEl.innerHTML = users
      .map(
        (u) => `
          <div class="user-box">
            <div><strong>User #${u.user_id}: ${u.user_name}</strong></div>
            <div class="muted-note">Mobile Number: <strong>${u.mobile_no}</strong></div>
            <div class="muted-note">Total Orders: ${u.total_orders} | Total Spent: ${formatMoney(u.total_spent)} | Items in Cart: ${u.cart_items_count}</div>
          </div>
        `
      )
      .join("");
  } catch (err) {
    ownerUsersListEl.innerHTML = `<div class="card"><p>${err.message}</p></div>`;
  }
}