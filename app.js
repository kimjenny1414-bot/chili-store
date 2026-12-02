
$("checkoutForm").onsubmit = async (e) => {
  e.preventDefault();

  const form = e.currentTarget;
  const entries = cartEntries();

  if (!entries.length) {
    alert("Your cart is empty.");
    return;
  }

  if (!db) {
    alert("Connection problem. Please try again later.");
    return;
  }

  const button = form.querySelector('button[type="submit"]');
  button.disabled = true;
  button.textContent = "Sending order...";

  try {
    const fd = new FormData(form);

    const payload = entries.map(x => ({
      product_id: x.product.id,
      quantity: x.qty
    }));

    const { error } = await db.rpc("create_chili_order", {
      p_customer_name: fd.get("customer"),
      p_phone: fd.get("phone"),
      p_address: fd.get("address"),
      p_items: payload
    });

    if (error) throw error;

    cart = {};
    saveCart();
    form.reset();

    $("cartDialog").close();
    renderCart();
    $("successDialog").showModal();

  } catch (error) {
    console.error("CHILI order error:", error);
    alert("Order error: " + (error.message || "Please try again."));
  } finally {
    button.disabled = false;
    button.textContent = "Place order";
    renderCartCount();
  }
};
