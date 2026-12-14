export async function mount(container, bridge, mod) {
  container.innerHTML = `<div class="workflow-scroll"><div class="assist-card"><h3>${mod.name}</h3><p class="insp-desc">${mod.description} Look for its 4 temporal presets directly under <strong>Looks &amp; Templates</strong>.</p></div></div>`;
}
