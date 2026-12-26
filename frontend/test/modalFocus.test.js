// @vitest-environment jsdom
import { afterEach, expect, test } from "vitest";
import { enableAutoUnmount, flushPromises as settle, mount } from "@vue/test-utils";
import BaseModal from "@/components/BaseModal.vue";

enableAutoUnmount(afterEach);

afterEach(() => {
  document.body.replaceChildren();
});

function render(props = {}, slots = {}) {
  return mount(BaseModal, {
    attachTo: document.body,
    props: { open: true, title: "测试弹窗", ...props },
    slots: {
      default: '<input id="first-field" /><input id="second-field" />',
      footer: '<button data-modal-cancel>取消</button>',
      ...slots,
    },
  });
}

test("opens with the first form control and restores the trigger focus", async () => {
  const trigger = document.createElement("button");
  trigger.id = "open-trigger";
  document.body.append(trigger);
  trigger.focus();

  const page = mount(BaseModal, {
    attachTo: document.body,
    props: { open: false, title: "测试弹窗" },
    slots: { default: '<input id="first-field" />' },
  });
  await page.setProps({ open: true });
  await settle();
  expect(document.activeElement?.id).toBe("first-field");

  await page.setProps({ open: false });
  await settle();
  expect(document.activeElement).toBe(trigger);
});

test("keeps Tab navigation inside the top modal", async () => {
  const page = render();
  await settle();
  const first = document.querySelector(".modal-close");
  const last = document.querySelector("[data-modal-cancel]");
  last.focus();

  document.dispatchEvent(new KeyboardEvent("keydown", { key: "Tab", bubbles: true }));
  expect(document.activeElement).toBe(first);

  document.dispatchEvent(new KeyboardEvent("keydown", {
    key: "Tab", shiftKey: true, bubbles: true,
  }));
  expect(document.activeElement).toBe(last);
  const outside = document.createElement("button");
  document.body.appendChild(outside);
  outside.focus();
  expect(document.activeElement.id).toBe("first-field");
  page.unmount();
});

test("Escape closes only the top-most modal, then the parent", async () => {
  const parent = render({}, { default: '<button data-modal-cancel>父级</button>' });
  await settle();
  const previous = document.activeElement;
  const child = render({}, { default: '<button data-modal-cancel>子级</button>' });
  await settle();
  const dialogs = document.querySelectorAll('[role="dialog"]');
  const titleIds = Array.from(dialogs, el => el.getAttribute("aria-labelledby"));
  expect(new Set(titleIds).size).toBe(2);
  expect(document.activeElement.textContent).toBe("子级");
  previous.focus();
  expect(document.activeElement.textContent).toBe("子级");

  document.dispatchEvent(new KeyboardEvent("keydown", { key: "Escape", bubbles: true }));
  expect(child.emitted("close")).toHaveLength(1);
  expect(parent.emitted("close")).toBeUndefined();

  await child.setProps({ open: false });
  await settle();
  expect(document.activeElement).toBe(previous);
  document.dispatchEvent(new KeyboardEvent("keydown", { key: "Escape", bubbles: true }));
  expect(parent.emitted("close")).toHaveLength(1);
});

test("busy modals keep their focus and ignore Escape", async () => {
  const page = render({ busy: true });
  await settle();
  const first = document.querySelector("#first-field");
  first.focus();

  document.dispatchEvent(new KeyboardEvent("keydown", { key: "Escape", bubbles: true }));
  document.querySelector(".modal-overlay").click();
  document.querySelector(".modal-close").click();
  expect(page.emitted("close")).toBeUndefined();
  expect(document.activeElement).toBe(first);
});

test("focus stays in the card while saving disables every control", async () => {
  const page = render({}, {
    default: '<input type="hidden" /><input disabled /><input id="name" />',
    footer: '<button id="save" autofocus>保存</button>',
  });
  await settle();
  const save = document.querySelector("#save");
  expect(document.activeElement).toBe(save);
  save.disabled = true;
  document.querySelector("#name").disabled = true;
  await page.setProps({ busy: true });
  expect(document.activeElement).toBe(document.querySelector(".modal-card"));
  const key = new KeyboardEvent("keydown", { key: "Tab", cancelable: true, bubbles: true });
  document.activeElement.dispatchEvent(key);
  expect(key.defaultPrevented).toBe(true);
  document.querySelector("#name").disabled = false;
  await page.setProps({ busy: false });
  expect(document.activeElement.id).toBe("name");
});
