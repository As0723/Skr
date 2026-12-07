const search = document.querySelector("#search");
const cards = [...document.querySelectorAll(".knowledge-card")];
const empty = document.querySelector("#empty");
search?.addEventListener("input", () => {
  const query = search.value.trim().toLocaleLowerCase();
  let visible = 0;
  for (const card of cards) {
    const match = (card.dataset.search + " " + card.innerText).toLocaleLowerCase().includes(query);
    card.hidden = !match;
    if (match) visible++;
  }
  empty.hidden = visible !== 0;
});
document.addEventListener("keydown", event => {
  if ((event.metaKey || event.ctrlKey) && event.key.toLowerCase() === "k") {
    event.preventDefault();
    search?.focus();
  }
});