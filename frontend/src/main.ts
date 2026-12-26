import { createApp } from "vue";
import { createPinia } from "pinia";

import App from "./App.vue";
import router from "./router";
import { initializeTheme } from "./composables/useTheme";

import "./styles/tokens.css";
import "./styles/base.css";
import "./styles/ui.css";

initializeTheme();
const app = createApp(App);
app.use(createPinia());
app.use(router);
app.mount("#app");
