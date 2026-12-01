// Tema salvo, aplicado antes da primeira pintura (padrão: escuro).
// Fica em arquivo próprio porque a CSP do app não permite script embutido na página.
try {
  if (JSON.parse(localStorage.getItem("treinos:prefs:v1") || "{}").tema === "claro") {
    document.documentElement.dataset.tema = "claro";
    document.querySelector('meta[name="theme-color"]').content = "#e9f2e9";
  }
} catch (e) {}
