const container = document.querySelector("#container");

if (container instanceof HTMLDivElement) {
  container.addEventListener("click", (event) => {
    const target = event.target;
    if (!(target instanceof Element) || !target.classList.contains("remove-btn")) return;
    target.closest(".item")?.remove();
  });
}
