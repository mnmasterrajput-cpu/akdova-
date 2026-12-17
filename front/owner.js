const OWNER_API_BASE = "https://akdova-backend.onrender.com";

let ownerItemsCache = [];
let selectedEditItemId = null;

function formatMoney(val) {
  return `₹${Number(val || 0).toLocaleString("en-IN")}`;
}

function escapeAttr(str) {
  return String(str || "").split(String.fromCharCode(34)).join("&quot;");
}

function activateOwnerTab(tabId) {
  const navButtons = document.querySelectorAll(".nav-link[data-tab]");
  const tabSections = document.querySelectorAll(".tab-content");

  navButtons.forEach((btn) => {
    btn.classList.toggle("active", btn.dataset.tab === tabId);
  });

  tabSections.forEach((sec) => {
    sec.classList.toggle("active", sec.id === tabId);
  });

  if (tabId === "edit-item") {
    loadOwnerItems();
  } else if (tabId === "order") {
    loadOwnerOrders();
  } else if (tabId === "users") {
    loadOwnerUsers();
  }
}

document.addEventListener("DOMContentLoaded", () => {
  const navMenu = document.querySelector(".nav-menu");
  const addItemForm = document.getElementById("addItemForm");
  const editItemForm = document.getElementById("editItemForm");
  const deleteItemBtn = document.getElementById("deleteItemBtn");

  if (navMenu) {
    navMenu.addEventListener("click", (e) => {
      const btn = e.target.closest(".nav-link[data-tab]");
      if (!btn) return;
      e.preventDefault();
      activateOwnerTab(btn.dataset.tab);
    });
  }

  if (addItemForm) {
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
  }

  if (editItemForm) {
    editItemForm.addEventListener("submit", async (e) => {
      e.preventDefault();
      const itemId = Number(document.getElementById("editItemId").value);
      if (!itemId) return;

      try {
        const res = await fetch(`${OWNER_API_BASE}/api/items/${itemId}`, {
          method: "PUT",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({
            product_name: document.getElementById("editProductName").value.trim(),
            real_price: Number(document.getElementById("editRealPrice").value),
            discount: Number(document.getElementById("editDiscount").value || 0),
            available_stock: Number(document.getElementById("editStock").value),
            available_sizes: document.getElementById("editSizes").value.trim(),
            about_product: document.getElementById("editAboutProduct").value.trim(),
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
  }

  if (deleteItemBtn) {
    deleteItemBtn.addEventListener("click", async () => {
      const itemId = Number(document.getElementById("editItemId").value);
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
        document.getElementById("editEditorWrap").style.display = "none";
        document.getElementById("editEmptyState").style.display = "block";
        await loadOwnerItems();
      } catch (err) {
        alert(err.message);
      }
    });
  }
});

async function loadOwnerItems() {
  const ownerItemsListEl = document.getElementById("ownerItemsList");
  const editEmptyStateEl = document.getElementById("editEmptyState");
  const editEditorWrapEl = document.getElementById("editEditorWrap");
  if (!ownerItemsListEl) return;

  ownerItemsListEl.innerHTML = `<p class="muted-note">Items load ho rahe hain...</p>`;

  try {
    const res = await fetch(`${OWNER_API_BASE}/api/items`);
    const data = await res.json();
    if (!res.ok) throw new Error(data.message || "Items fetch error");

    ownerItemsCache = data.items || [];
    if (!ownerItemsCache.length) {
      ownerItemsListEl.innerHTML = `<p class="muted-note">Koi item upload nahi hua hai.</p>`;
      if (editEditorWrapEl) editEditorWrapEl.style.display = "none";
      if (editEmptyStateEl) editEmptyStateEl.style.display = "block";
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
  const editEmptyStateEl = document.getElementById("editEmptyState");
  const editEditorWrapEl = document.getElementById("editEditorWrap");
  const editPreviewImagesEl = document.getElementById("editPreviewImages");
  const ownerItemsListEl = document.getElementById("ownerItemsList");

  selectedEditItemId = item.item_id;
  if (editEmptyStateEl) editEmptyStateEl.style.display = "none";
  if (editEditorWrapEl) editEditorWrapEl.style.display = "block";

  if (ownerItemsListEl) {
    ownerItemsListEl.querySelectorAll(".owner-item-row").forEach((row) => {
      row.classList.toggle("selected", Number(row.dataset.id) === Number(item.item_id));
    });
  }

  const imgs = [];
  if (item.main_img) imgs.push({ url: item.main_img, tag: "Main" });
  (item.other_images || []).forEach((img, idx) => {
    imgs.push({ url: img.url, tag: `Other ${idx + 1}` });
  });

  if (editPreviewImagesEl) {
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
  }

  document.getElementById("editItemId").value = item.item_id;
  document.getElementById("editProductName").value = item.product_name || "";
  document.getElementById("editRealPrice").value = item.real_price ?? 0;
  document.getElementById("editDiscount").value = item.discount ?? 0;
  document.getElementById("editStock").value = item.available_stock ?? 0;
  document.getElementById("editSizes").value = (item.available_sizes || []).join(", ");
  document.getElementById("editAboutProduct").value = item.about_product || "";
}

async function loadOwnerOrders() {
  const ownerOrdersListEl = document.getElementById("ownerOrdersList");
  if (!ownerOrdersListEl) return;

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
      .map((ord) => {
        const isCancelled = Boolean(ord.is_cancelled) || ord.order_status === "Cancelled";
        return `
          <div
            class="order-box"
            style="${isCancelled ? "background:#fee2e2; border:2px solid #dc2626;" : ""}"
          >
            <div class="order-top">
              <div>
                <strong>Order #${ord.order_id}</strong> — Total: <strong>${formatMoney(ord.total_amount)}</strong>
                | Payment: <strong>${ord.payment_method || "COD"}</strong>
                ${
                  isCancelled
                    ? `<span style="margin-left:8px; padding:2px 8px; border-radius:6px; background:#dc2626; color:#fff; font-weight:700;">CANCELLED</span>`
                    : ""
                }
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

            <div style="margin-top:12px; padding-top:10px; border-top:1px dashed #cbd5e1;">
              <strong>Tracking Updates (User ko dikhengi):</strong>
              <div style="display:grid; grid-template-columns:repeat(auto-fit, minmax(200px, 1fr)); gap:8px; margin-top:8px;">
                <input
                  type="text"
                  class="track-step1-input"
                  data-order-id="${ord.order_id}"
                  placeholder="1. Order pack ho gaya + kab tak pahunchega"
                  value="${escapeAttr(ord.tracking_step1 || "")}"
                  style="padding:8px; border:1px solid #cbd5e1; border-radius:6px;"
                />
                <input
                  type="text"
                  class="track-step2-input"
                  data-order-id="${ord.order_id}"
                  placeholder="2. Yahan pahunch gaya (Location)"
                  value="${escapeAttr(ord.tracking_step2 || "")}"
                  style="padding:8px; border:1px solid #cbd5e1; border-radius:6px;"
                />
                <input
                  type="text"
                  class="track-step3-input"
                  data-order-id="${ord.order_id}"
                  placeholder="3. Aaj deliver ho jayega"
                  value="${escapeAttr(ord.tracking_step3 || "")}"
                  style="padding:8px; border:1px solid #cbd5e1; border-radius:6px;"
                />
              </div>
              <button
                type="button"
                class="btn-primary save-tracking-btn"
                data-order-id="${ord.order_id}"
                style="margin-top:8px;"
              >
                Save Tracking
              </button>
            </div>
          </div>
        `;
      })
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
          await loadOwnerOrders();
        }
      });
    });

    ownerOrdersListEl.querySelectorAll(".save-tracking-btn").forEach((btn) => {
      btn.addEventListener("click", async () => {
        const orderId = btn.dataset.orderId;
        const step1Input = ownerOrdersListEl.querySelector(`.track-step1-input[data-order-id="${orderId}"]`);
        const step2Input = ownerOrdersListEl.querySelector(`.track-step2-input[data-order-id="${orderId}"]`);
        const step3Input = ownerOrdersListEl.querySelector(`.track-step3-input[data-order-id="${orderId}"]`);

        btn.disabled = true;
        btn.textContent = "Saving...";

        try {
          const resTrack = await fetch(`${OWNER_API_BASE}/api/orders/${orderId}/tracking`, {
            method: "PATCH",
            headers: { "Content-Type": "application/json" },
            body: JSON.stringify({
              tracking_step1: step1Input ? step1Input.value.trim() : "",
              tracking_step2: step2Input ? step2Input.value.trim() : "",
              tracking_step3: step3Input ? step3Input.value.trim() : "",
            }),
          });
          const dataTrack = await resTrack.json();
          if (!resTrack.ok) {
            throw new Error(dataTrack.message || `Tracking save nahi ho payi (Status ${resTrack.status}).`);
          }

          alert(`Order #${orderId} tracking update ho gayi!`);
          await loadOwnerOrders();
        } catch (err) {
          alert(err.message);
        } finally {
          btn.disabled = false;
          btn.textContent = "Save Tracking";
        }
      });
    });
  } catch (err) {
    ownerOrdersListEl.innerHTML = `<div class="card"><p>${err.message}</p></div>`;
  }
}

async function loadOwnerUsers() {
  const ownerUsersListEl = document.getElementById("ownerUsersList");
  if (!ownerUsersListEl) return;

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
