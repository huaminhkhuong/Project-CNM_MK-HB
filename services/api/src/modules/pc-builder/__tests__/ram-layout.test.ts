import assert from "node:assert/strict";
import { test } from "node:test";
import { chooseRamLayout } from "../ram-layout";

const board = { specs: { ram_slots: "2", ram_type: "DDR4" } };
const single = { name: "16GB DDR4 (1x16GB)", price: 1000000, stock: 10 };
const loose = { name: "8GB DDR4 (1x8GB)", price: 420000, stock: 10 };
const kit = { name: "16GB DDR4 (2x8GB)", price: 890000, stock: 5 };

test("recommends two matching singles at their combined price and keeps the 16 GB alternative", () => {
  const choice = chooseRamLayout(single, [single, loose, kit], board, 1200000);
  assert.equal(choice?.item, loose);
  assert.equal(choice?.quantity, 2);
  assert.equal(choice?.price, 840000);
  assert.equal(choice?.capacity, 16);
  assert.equal(choice?.previous, single);
});

test("recommends one kit when it costs less or only one loose stick remains", () => {
  assert.equal(chooseRamLayout(single, [{ ...loose, stock: 1 }, kit], board, 1200000)?.quantity, 1);
  assert.equal(chooseRamLayout(single, [loose, { ...kit, price: 800000 }], board, 1200000)?.quantity, 1);
});

test("retains the single when the pair exceeds the budget, slots are unknown or the user wants to leave one free", () => {
  assert.equal(chooseRamLayout(single, [kit], board, 800000), null);
  assert.equal(chooseRamLayout(single, [kit], { specs: { ram_type: "DDR4" } }, 1200000), null);
  assert.equal(chooseRamLayout(single, [kit], board, 1200000, true), null);
  assert.equal(chooseRamLayout(single, [{ ...kit, name: "16GB DDR5 (2x8GB)" }], board, 1200000), null);
  assert.equal(chooseRamLayout(single, [{ ...kit, name: "32GB DDR4 (2x16GB)" }], board, 1200000), null);
});
