const API_BASE = "https://akdova-backend.onrender.com";
const USER_STORAGE_KEY = "akdova_user";

// Storefront & Modal DOM
const productsGrid = document.getElementById("products-grid");
const itemsCountEl = document.getElementById("items-count");
const navCartCountEl = document.getElementById("nav-cart-count");

const modal = document.getElementById("product-modal");
const closeModalBtn = document.getElementById("close-modal-btn");
const modalScrollGallery = document.getElementById("modal-scroll-gallery");
const modalItemIdEl = document.getElementById("modal-item-id");
const modalStockEl = document.getElementById("modal-stock");
const modalTitleEl = document.getElementById("modal-title");
const modalFinalPriceEl = document.getElementById("modal-final-price");
const modalRealPriceEl = document.getElementById("modal-real-price");
const modalDiscountTagEl = document.getElementById("modal-discount-tag");
const modalAboutEl = document.getElementById("modal-about");
const modalSizesEl = document.getElementById("modal-sizes");
const qtyMinusBtn = document.getElementById("qty-minus");
const qtyPlusBtn = document.getElementById("qty-plus");
const qtyValueEl = document.getElementById("qty-value");
const modalTotalPriceEl = document.getElementById("modal-total-price");
const shopBtnTotalEl = document.getElementById("shop-btn-total");
const modalCartBtn = document.getElementById("modal-cart-btn");
const modalShopBtn = document.getElementById("modal-shop-btn");

// Login Guard & Account DOM
const loginModal = document.getElementById("login-modal");
const closeLoginModalBtn = document.getElementById("close-login-modal-btn");
const guardLoginForm = document.getElementById("guard-login-form");
const guardMobileInput = document.getElementById("guard-mobile");
const guardUsernameInput = document.getElementById("guard-username");

const accountLoginForm = document.getElementById("account-login-form");
const accMobileInput = document.getElementById("acc-mobile");
const accUsernameInput = document.getElementById("acc-username");
const accountStatusCard = document.getElementById("account-status-card");

// Cart & Orders DOM
const cartItemsListEl = document.getElementById("cart-items-list");
const cartFooterEl = document.getElementById("cart-footer");
const cartGrandTotalEl = document.getElementById("cart-grand-total");
const cartCheckoutBtn = document.getElementById("cart-checkout-btn");
const cartUserLabelEl = document.getElementById("cart-user-label");

const ordersListEl = document.getElementById("orders-list");
const orderUserLabelEl = document.getElementById("order-user-label");

// Delivery Modal DOM
const deliveryModal = document.getElementById("delivery-modal");
const closeDeliveryModalBtn = document.getElementById("close-delivery-modal-btn");
const deliveryForm = document.getElementById("delivery-form");
const deliveryTotalPreviewEl = document.getElementById("delivery-total-preview");
const delNameInput = document.getElementById("del-name");
const delPhoneInput = document.getElementById("del-phone");
const delAddressInput = document.getElementById("del-address");
const delCityInput = document.getElementById("del-city");
const delPincodeInput = document.getElementById("del-pincode");
const confirmOrderBtn = document.getElementById("confirm-order-btn");

let allProducts = [];
let activeProduct = null;
let selectedSize = null;
let selectedQty = 1;
let pendingAfterLoginCallback = null;
let pendingCheckoutData = null; // { source: "direct" | "cart", item?, total }
let isPlacingOrder = false;

function formatINR(amount) {
  return `₹${Number(amount || 0).toLocaleString("en-IN")}`;
}

// Single Source of Auth State
function getLoggedInUser() {
  try {
    const raw = localStorage.getItem(USER_STORAGE_KEY);
    if (!raw) return null;
    const user = JSON.parse(raw);
    if (!user || !user.mobile_number) return null;
    return user;
  } catch {
    return null;
  }
}

function setLoggedInUser(user) {
  localStorage.setItem(
    USER_STORAGE_KEY,
    JSON.stringify({
      user_id: user.user_id || null,
      mobile_number: String(user.mobile_number).trim(),
      username: String(user.username || user.user_name || "").trim(),
    })
  );
  renderAccountUI();
  refreshCartCountBadge();
}

function logoutUser() {
  localStorage.removeItem(USER_STORAGE_KEY);
  navCartCountEl.textContent = "0";
  renderAccountUI();
  cartItemsListEl.innerHTML = `<p>Cart dekhne ke liye login karo.</p>`;
  cartFooterEl.style.display = "none";
  ordersListEl.innerHTML = `<p>Orders dekhne ke liye login karo.</p>`;
}

function openLoginModal(onSuccessCallback = null) {
  pendingAfterLoginCallback = onSuccessCallback;
  loginModal.classList.add("open");
  loginModal.setAttribute("aria-hidden", "false");
}

function closeLoginModal() {
  loginModal.classList.remove("open");
  loginModal.setAttribute("aria-hidden", "true");
}

function requireLoginOrRun(callback) {
  const user = getLoggedInUser();
  if (user && user.mobile_number) {
    callback(user);
    return;
  }
  openLoginModal((loggedUser) => callback(loggedUser));
}

async function submitLoginRequest(mobileNo, userName) {
  const res = await fetch(`${API_BASE}/api/auth/login`, {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify({ mobile_no: mobileNo, user_name: userName }),
  });
  const data = await res.json();
  if (!res.ok) {
    throw new Error(data.message || "Login failed");
  }
  const normalizedUser = {
    user_id: data.user.user_id,
    mobile_number: data.user.mobile_no,
    username: data.user.user_name,
  };
  setLoggedInUser(normalizedUser);
  return normalizedUser;
}

guardLoginForm.addEventListener("submit", async (e) => {
  e.preventDefault();
  try {
    const loggedUser = await submitLoginRequest(
      guardMobileInput.value.trim(),
      guardUsernameInput.value.trim()
    );
    closeLoginModal();
    guardLoginForm.reset();
    if (typeof pendingAfterLoginCallback === "function") {
      const cb = pendingAfterLoginCallback;
      pendingAfterLoginCallback = null;
      cb(loggedUser);
    }
  } catch (err) {
    alert(err.message);
  }
});

accountLoginForm.addEventListener("submit", async (e) => {
  e.preventDefault();
  try {
    await submitLoginRequest(accMobileInput.value.trim(), accUsernameInput.value.trim());
    alert("Account login saved!");
  } catch (err) {
    alert(err.message);
  }
});

closeLoginModalBtn.addEventListener("click", closeLoginModal);
loginModal.addEventListener("click", (e) => {
  if (e.target === loginModal) closeLoginModal();
});

function renderAccountUI() {
  const user = getLoggedInUser();
  if (!user) {
    accountStatusCard.innerHTML = `<strong>Status:</strong> Logged Out — Cart ya Order ke waqt ya yahan se login karo.`;
    accMobileInput.value = "";
    accUsernameInput.value = "";
    return;
  }

  accMobileInput.value = user.mobile_number;
  accUsernameInput.value = user.username || "";

  accountStatusCard.innerHTML = `
    <div><strong>Logged In User:</strong> ${user.username || "Customer"}</div>
    <div><strong>Mobile Number:</strong> ${user.mobile_number}</div>
    <button type="button" id="logout-btn" class="btn-logout-sm">Logout</button>
  `;

  document.getElementById("logout-btn").addEventListener("click", logoutUser);
}

// Navigation Tab Switching
function switchTab(tabName) {
  document.querySelectorAll(".nav-link[data-tab]").forEach((link) => {
    link.classList.toggle("active", link.dataset.tab === tabName);
  });

  document.querySelectorAll(".tab-panel").forEach((panel) => {
    panel.classList.remove("active");
  });

  const targetPanel = document.getElementById(`tab-${tabName}`);
  if (targetPanel) {
    targetPanel.classList.add("active");
  }

  if (tabName === "cart") {
    requireLoginOrRun(() => loadUserCart());
  } else if (tabName === "order") {
    requireLoginOrRun(() => loadUserOrders());
  } else if (tabName === "account") {
    renderAccountUI();
  }
}

document.querySelectorAll("[data-tab]").forEach((el) => {
  el.addEventListener("click", (e) => {
    e.preventDefault();
    switchTab(el.dataset.tab);
  });
});

// Storefront & Product Modal
function updateTotalPriceUI() {
  if (!activeProduct) return;
  const total = activeProduct.final_price * selectedQty;
  qtyValueEl.textContent = selectedQty;
  modalTotalPriceEl.textContent = formatINR(total);
  shopBtnTotalEl.textContent = formatINR(total);
}

function renderProducts(items) {
  itemsCountEl.textContent = `${items.length} ${items.length === 1 ? "Item" : "Items"}`;

  if (!items.length) {
    productsGrid.innerHTML = `<p>Abhi koi item available nahi hai.</p>`;
    return;
  }

  productsGrid.innerHTML = items
    .map((item) => {
      const imgSrc = item.main_img || "image.png";
      return `
        <article class="product-card" data-item-id="${item.item_id}">
          <div class="product-img-box">
            ${item.discount > 0 ? `<span class="card-discount-pill">${item.discount}% OFF</span>` : ""}
            <img src="${imgSrc}" alt="${item.product_name}" loading="lazy" />
          </div>
          <div class="card-info">
            <span class="card-id-text">Item ID: #${item.item_id}</span>
            <h3 class="card-title">${item.product_name}</h3>
            <div class="card-price-row">
              <span class="final-price">${formatINR(item.final_price)}</span>
              ${
                item.discount > 0
                  ? `<span class="real-price">${formatINR(item.real_price)}</span>
                     <span class="discount-tag">${item.discount}% off</span>`
                  : ""
              }
            </div>
          </div>
        </article>
      `;
    })
    .join("");

  document.querySelectorAll(".product-card").forEach((card) => {
    card.addEventListener("click", () => {
      const itemId = Number(card.dataset.itemId);
      sessionStorage.setItem("akdova_selected_item_id", String(itemId));
      const found = allProducts.find((p) => Number(p.item_id) === itemId);
      if (found) openProductModal(found);
    });
  });
}

function openProductModal(product) {
  activeProduct = product;
  selectedQty = 1;
  selectedSize = product.available_sizes.length ? product.available_sizes[0] : "Free Size";

  sessionStorage.setItem("akdova_active_item_id", String(product.item_id));

  modalItemIdEl.textContent = `Item ID: #${product.item_id}`;
  modalStockEl.textContent =
    product.available_stock > 0
      ? `Stock Available: ${product.available_stock}`
      : "Out of Stock";
  modalTitleEl.textContent = product.product_name;
  modalFinalPriceEl.textContent = formatINR(product.final_price);

  if (product.discount > 0) {
    modalRealPriceEl.style.display = "inline";
    modalRealPriceEl.textContent = formatINR(product.real_price);
    modalDiscountTagEl.style.display = "inline";
    modalDiscountTagEl.textContent = `${product.discount}% OFF`;
  } else {
    modalRealPriceEl.style.display = "none";
    modalDiscountTagEl.style.display = "none";
  }

  modalAboutEl.textContent =
    product.about_product || "No extra product description provided.";

  const slides = [];
  if (product.main_img) slides.push({ url: product.main_img, label: "Main Image" });
  product.other_images.forEach((img, idx) => {
    slides.push({ url: img.url, label: `Other Image ${idx + 1}` });
  });
  if (!slides.length) slides.push({ url: "image.png", label: "Main Image" });

  modalScrollGallery.innerHTML = slides
    .map(
      (s) => `
        <div class="gallery-slide">
          <img src="${s.url}" alt="${product.product_name} - ${s.label}" />
          <span class="slide-tag">${s.label}</span>
        </div>
      `
    )
    .join("");
  modalScrollGallery.scrollLeft = 0;

  if (product.available_sizes.length) {
    modalSizesEl.innerHTML = product.available_sizes
      .map(
        (sz, i) =>
          `<button type="button" class="size-chip ${i === 0 ? "active" : ""}" data-size="${sz}">${sz}</button>`
      )
      .join("");

    modalSizesEl.querySelectorAll(".size-chip").forEach((btn) => {
      btn.addEventListener("click", () => {
        modalSizesEl.querySelectorAll(".size-chip").forEach((b) => b.classList.remove("active"));
        btn.classList.add("active");
        selectedSize = btn.dataset.size;
      });
    });
  } else {
    modalSizesEl.innerHTML = `<span class="items-count">Standard / Free Size</span>`;
  }

  updateTotalPriceUI();
  modal.classList.add("open");
  modal.setAttribute("aria-hidden", "false");
}

function closeProductModal() {
  modal.classList.remove("open");
  modal.setAttribute("aria-hidden", "true");
}

qtyMinusBtn.addEventListener("click", () => {
  if (selectedQty > 1) {
    selectedQty -= 1;
    updateTotalPriceUI();
  }
});

qtyPlusBtn.addEventListener("click", () => {
  if (!activeProduct) return;
  const maxStock = Math.max(1, activeProduct.available_stock || 1);
  if (selectedQty < maxStock) {
    selectedQty += 1;
    updateTotalPriceUI();
  }
});

async function addItemToCartApi(user, payload) {
  const res = await fetch(`${API_BASE}/api/cart`, {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify({
      mobile_no: user.mobile_number,
      user_name: user.username || "Customer",
      item_id: payload.item_id,
      selected_size: payload.selected_size,
      quantity: payload.quantity,
    }),
  });
  const data = await res.json();
  if (!res.ok) throw new Error(data.message || "Cart add failed");
  await refreshCartCountBadge();
  alert("Item cart mein add ho gaya!");
}

modalCartBtn.addEventListener("click", () => {
  if (!activeProduct) return;
  const payload = {
    item_id: activeProduct.item_id,
    selected_size: selectedSize,
    quantity: selectedQty,
  };
  requireLoginOrRun((user) => addItemToCartApi(user, payload).catch((e) => alert(e.message)));
});

modalShopBtn.addEventListener("click", () => {
  if (!activeProduct) return;
  const total = activeProduct.final_price * selectedQty;
  const checkoutPayload = {
    source: "direct",
    item: {
      item_id: activeProduct.item_id,
      selected_size: selectedSize,
      quantity: selectedQty,
    },
    total,
  };

  requireLoginOrRun((user) => {
    closeProductModal();
    openDeliveryModal(user, checkoutPayload);
  });
});

// Cart Operations
async function refreshCartCountBadge() {
  const user = getLoggedInUser();
  if (!user) {
    navCartCountEl.textContent = "0";
    return;
  }
  try {
    const res = await fetch(`${API_BASE}/api/cart/${encodeURIComponent(user.mobile_number)}`);
    const data = await res.json();
    if (res.ok) {
      const count = (data.items || []).reduce((sum, i) => sum + Number(i.quantity), 0);
      navCartCountEl.textContent = String(count);
    }
  } catch {
    // ignore badge error
  }
}

async function loadUserCart() {
  const user = getLoggedInUser();
  if (!user) return;

  cartUserLabelEl.textContent = `Mobile: ${user.mobile_number}`;
  cartItemsListEl.innerHTML = `<p>Cart load ho raha hai...</p>`;

  try {
    const res = await fetch(`${API_BASE}/api/cart/${encodeURIComponent(user.mobile_number)}`);
    const data = await res.json();
    if (!res.ok) throw new Error(data.message || "Failed to load cart");

    const items = data.items || [];
    navCartCountEl.textContent = String(
      items.reduce((sum, i) => sum + Number(i.quantity), 0)
    );

    if (!items.length) {
      cartItemsListEl.innerHTML = `<p>Tumhara cart abhi khali hai.</p>`;
      cartFooterEl.style.display = "none";
      return;
    }

    cartItemsListEl.innerHTML = items
      .map(
        (item) => `
          <div class="cart-row">
            <div class="cart-left">
              <img src="${item.main_img}" alt="${item.product_name}" class="cart-thumb" />
              <div>
                <strong>${item.product_name}</strong>
                <div>Size: ${item.selected_size} | Qty: ${item.quantity}</div>
                <div>Price: ${formatINR(item.unit_price)} each</div>
              </div>
            </div>
            <div>
              <strong>${formatINR(item.line_total)}</strong>
              <button type="button" class="btn-danger-sm" data-cart-id="${item.cart_id}">Remove</button>
            </div>
          </div>
        `
      )
      .join("");

    cartItemsListEl.querySelectorAll("[data-cart-id]").forEach((btn) => {
      btn.addEventListener("click", async () => {
        await fetch(`${API_BASE}/api/cart/${btn.dataset.cartId}`, { method: "DELETE" });
        loadUserCart();
      });
    });

    cartGrandTotalEl.textContent = formatINR(data.grand_total);
    cartFooterEl.style.display = "flex";
    cartCheckoutBtn.onclick = () => {
      openDeliveryModal(user, { source: "cart", total: data.grand_total });
    };
  } catch (err) {
    cartItemsListEl.innerHTML = `<p>${err.message}</p>`;
  }
}

// Delivery & Order Placement (with Double-Click / Loading Protection)
function openDeliveryModal(user, checkoutPayload) {
  pendingCheckoutData = checkoutPayload;
  deliveryTotalPreviewEl.textContent = formatINR(checkoutPayload.total);
  delNameInput.value = user.username || "";
  delPhoneInput.value = user.mobile_number || "";
  const defaultCodRadio = deliveryForm.querySelector('input[name="payment_method"][value="COD"]');
  if (defaultCodRadio) defaultCodRadio.checked = true;
  confirmOrderBtn.disabled = false;
  confirmOrderBtn.textContent = "Confirm Order";
  deliveryModal.classList.add("open");
  deliveryModal.setAttribute("aria-hidden", "false");
}

function closeDeliveryModal() {
  if (isPlacingOrder) return;
  deliveryModal.classList.remove("open");
  deliveryModal.setAttribute("aria-hidden", "true");
}

deliveryForm.addEventListener("submit", async (e) => {
  e.preventDefault();
  if (isPlacingOrder) return;

  const user = getLoggedInUser();
  if (!user || !pendingCheckoutData) return;

  const selectedPaymentEl = deliveryForm.querySelector('input[name="payment_method"]:checked');
  const paymentMethod = selectedPaymentEl ? selectedPaymentEl.value : "COD";

  isPlacingOrder = true;
  confirmOrderBtn.disabled = true;
  confirmOrderBtn.textContent = "Order Place Ho Raha Hai...";

  try {
    const res = await fetch(`${API_BASE}/api/orders`, {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({
        mobile_no: user.mobile_number,
        user_name: user.username || delNameInput.value.trim(),
        customer_name: delNameInput.value.trim(),
        delivery_phone: delPhoneInput.value.trim(),
        delivery_address: delAddressInput.value.trim(),
        city: delCityInput.value.trim(),
        pincode: delPincodeInput.value.trim(),
        payment_method: paymentMethod,
        source: pendingCheckoutData.source,
        item: pendingCheckoutData.item || null,
      }),
    });

    const data = await res.json();
    if (!res.ok) throw new Error(data.message || "Order failed");

    isPlacingOrder = false;
    confirmOrderBtn.disabled = false;
    confirmOrderBtn.textContent = "Confirm Order";

    closeDeliveryModal();
    deliveryForm.reset();
    pendingCheckoutData = null;

    await refreshCartCountBadge();
    alert(`Order #${data.order_id} (${paymentMethod}) place ho gaya! Total: ${formatINR(data.total_amount)}`);
    switchTab("order");
  } catch (err) {
    isPlacingOrder = false;
    confirmOrderBtn.disabled = false;
    confirmOrderBtn.textContent = "Confirm Order";
    alert(err.message);
  }
});

closeDeliveryModalBtn.addEventListener("click", closeDeliveryModal);
deliveryModal.addEventListener("click", (e) => {
  if (e.target === deliveryModal) closeDeliveryModal();
});

// My Orders View (Tracking + Cancel Button)
async function loadUserOrders() {
  const user = getLoggedInUser();
  if (!user) return;

  orderUserLabelEl.textContent = `Mobile: ${user.mobile_number}`;
  ordersListEl.innerHTML = `<p>Orders load ho rahe hain...</p>`;

  try {
    const res = await fetch(
      `${API_BASE}/api/orders/user/${encodeURIComponent(user.mobile_number)}`
    );
    const data = await res.json();
    if (!res.ok) throw new Error(data.message || "Failed to load orders");

    const activeOrders = (data.orders || []).filter(
      (ord) => !(Boolean(ord.is_cancelled) || ord.order_status === "Cancelled")
    );

    if (!activeOrders.length) {
      ordersListEl.innerHTML = `<p>Abhi tak koi active order nahi hai.</p>`;
      return;
    }

    ordersListEl.innerHTML = activeOrders
      .map(
        (ord) => `
          <div class="order-card">
            <div style="display:flex; justify-content:space-between; align-items:center; gap:10px; flex-wrap:wrap;">
              <div>
                <strong>Order #${ord.order_id}</strong> — Status: <strong>${ord.order_status}</strong>
                | Payment: <strong>${ord.payment_method || "COD"}</strong>
              </div>
              <button type="button" class="btn-danger-sm cancel-order-btn" data-order-id="${ord.order_id}">Cancel Order</button>
            </div>

            <div>Total: <strong>${formatINR(ord.total_amount)}</strong></div>
            <div>Deliver To: ${ord.customer_name} (${ord.delivery_phone}), ${ord.delivery_address}, ${ord.city} - ${ord.pincode}</div>

            <div style="margin-top:10px; padding:10px; border-radius:8px; background:#f8fafc; border:1px solid #e2e8f0;">
              <strong>Order Tracking:</strong>
              <div style="margin-top:4px;">1. Pack & Delivery Date: <span>${ord.tracking_step1 || "Pending"}</span></div>
              <div>2. Current Location: <span>${ord.tracking_step2 || "Pending"}</span></div>
              <div>3. Out for Delivery Today: <span>${ord.tracking_step3 || "Pending"}</span></div>
            </div>

            <ul style="margin-top:8px; padding-left:18px;">
              ${ord.items
                .map(
                  (it) =>
                    `<li>${it.product_name} (Size: ${it.selected_size}, Qty: ${it.quantity}) — ${formatINR(it.line_total)}</li>`
                )
                .join("")}
            </ul>
          </div>
        `
      )
      .join("");

    ordersListEl.querySelectorAll(".cancel-order-btn").forEach((btn) => {
      btn.addEventListener("click", async () => {
        const orderId = btn.dataset.orderId;
        const ok = confirm(`Kya aap Order #${orderId} cancel karna chahte hain?`);
        if (!ok) return;

        btn.disabled = true;
        btn.textContent = "Cancelling...";

        try {
          const resCancel = await fetch(`${API_BASE}/api/orders/${orderId}/cancel`, {
            method: "PATCH",
            headers: { "Content-Type": "application/json" },
            body: JSON.stringify({ mobile_no: user.mobile_number }),
          });
          const dataCancel = await resCancel.json();
          if (!resCancel.ok) throw new Error(dataCancel.message || "Cancel nahi ho paya.");

          alert(`Order #${orderId} cancel ho gaya.`);
          await loadUserOrders();
        } catch (err) {
          btn.disabled = false;
          btn.textContent = "Cancel Order";
          alert(err.message);
        }
      });
    });
  } catch (err) {
    ordersListEl.innerHTML = `<p>${err.message}</p>`;
  }
}

closeModalBtn.addEventListener("click", closeProductModal);
modal.addEventListener("click", (e) => {
  if (e.target === modal) closeProductModal();
});

async function loadStorefrontItems() {
  try {
    const res = await fetch(`${API_BASE}/api/items`);
    const data = await res.json();
    if (!res.ok) throw new Error(data.message || "Failed to load items");
    allProducts = data.items || [];
    renderProducts(allProducts);
  } catch (err) {
    console.error("Storefront fetch error:", err);
    itemsCountEl.textContent = "Error";
    productsGrid.innerHTML = `<p>Products load nahi ho paaye. Backend check karo.</p>`;
  }
}

renderAccountUI();
refreshCartCountBadge();
loadStorefrontItems();