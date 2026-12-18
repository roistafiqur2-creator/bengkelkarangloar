"use client";

import { formatDateID, formatNumber } from "./format";

export interface ReceiptPrintItem {
  productname: string;
  qty: number;
  sellprice: number;
  subtotal: number;
}

export interface ReceiptPrintPayload {
  invoiceno: string;
  createdat: string;
  cashiername: string;
  paymentmethod: string;
  totalamount: number;
  paidamount: number;
  changeamount: number;
  items: ReceiptPrintItem[];
  shop?: {
    shopname?: string;
    shopaddress?: string;
    shopphone?: string;
    receiptfooter?: string;
  };
}

interface BluetoothGattCharLike {
  writeValue: (data: BufferSource) => Promise<void>;
  writeValueWithoutResponse?: (data: BufferSource) => Promise<void>;
  properties?: {
    write?: boolean;
    writeWithoutResponse?: boolean;
  };
}

interface BluetoothDeviceLike {
  name?: string;
  gatt?: {
    connected: boolean;
    connect: () => Promise<{
      getPrimaryServices: () => Promise<
        Array<{
          getCharacteristics: () => Promise<BluetoothGattCharLike[]>;
        }>
      >;
    }>;
  };
}

let savedDevice: BluetoothDeviceLike | null = null;
let savedCharacteristic: BluetoothGattCharLike | null = null;

const COMMON_PRINTER_SERVICES = [
  "000018f0-0000-1000-8000-00805f9b34fb",
  "0000ff00-0000-1000-8000-00805f9b34fb",
  "0000ffe0-0000-1000-8000-00805f9b34fb",
  "49535343-fe7d-4ae5-8fa9-9fafd205e455",
  "e7810a71-73ae-499d-8c15-faa9aef0c3f2",
];

export function isWebBluetoothSupported(): boolean {
  return (
    typeof navigator !== "undefined" &&
    "bluetooth" in navigator &&
    typeof (navigator as unknown as { bluetooth?: unknown }).bluetooth === "object"
  );
}

export function getConnectedPrinterName(): string | null {
  if (savedDevice?.gatt?.connected && savedCharacteristic) {
    return savedDevice.name || "Printer Thermal 58mm";
  }
  return null;
}

export async function connectBluetoothPrinter(): Promise<string> {
  if (!isWebBluetoothSupported()) {
    throw new Error(
      "Browser ini belum mendukung Web Bluetooth langsung. Gunakan Google Chrome di Android/Windows atau pilih Cetak PDF/Browser."
    );
  }

  const bt = (
    navigator as unknown as {
      bluetooth: {
        requestDevice: (opts: {
          acceptAllDevices: boolean;
          optionalServices: string[];
        }) => Promise<BluetoothDeviceLike>;
      };
    }
  ).bluetooth;

  const device = await bt.requestDevice({
    acceptAllDevices: true,
    optionalServices: COMMON_PRINTER_SERVICES,
  });

  if (!device.gatt) {
    throw new Error("Perangkat Bluetooth tidak mendukung GATT Printer.");
  }

  const server = await device.gatt.connect();
  const services = await server.getPrimaryServices();

  let targetChar: BluetoothGattCharLike | null = null;
  for (const service of services) {
    const chars = await service.getCharacteristics();
    for (const ch of chars) {
      if (ch.properties?.write || ch.properties?.writeWithoutResponse) {
        targetChar = ch;
        break;
      }
    }
    if (targetChar) break;
  }

  if (!targetChar) {
    throw new Error(
      "Karakteristik cetak tidak ditemukan pada perangkat Bluetooth yang dipilih."
    );
  }

  savedDevice = device;
  savedCharacteristic = targetChar;
  return device.name || "Printer Thermal 58mm";
}

function padTwoCols(left: string, right: string, width = 32): string {
  const cleanLeft = left.slice(0, width - right.length - 1);
  const spaces = Math.max(1, width - cleanLeft.length - right.length);
  return cleanLeft + " ".repeat(spaces) + right;
}

function wrapText(text: string, width = 32): string[] {
  const words = text.trim().split(/\s+/);
  const lines: string[] = [];
  let current = "";
  for (const word of words) {
    if (!current) {
      current = word;
    } else if (current.length + 1 + word.length <= width) {
      current += " " + word;
    } else {
      lines.push(current);
      current = word;
    }
  }
  if (current) lines.push(current);
  return lines.length > 0 ? lines : [""];
}

function encodeAscii(str: string): number[] {
  const bytes: number[] = [];
  for (let i = 0; i < str.length; i++) {
    const code = str.charCodeAt(i);
    bytes.push(code <= 0x7f ? code : 0x3f);
  }
  return bytes;
}

function buildEscPosBytes(receipt: ReceiptPrintPayload): Uint8Array {
  const ESC = 0x1b;
  const GS = 0x1d;
  const LF = 0x0a;
  const buf: number[] = [];

  const pushCmd = (...bytes: number[]) => buf.push(...bytes);
  const pushLine = (text: string) => {
    buf.push(...encodeAscii(text), LF);
  };

  const shopName = (receipt.shop?.shopname || "BENGKEL KARANG LOAR").toUpperCase();
  const shopAddress = receipt.shop?.shopaddress || "";
  const shopPhone = receipt.shop?.shopphone || "";
  const footer = receipt.shop?.receiptfooter || "Terima kasih!";

  // Init printer
  pushCmd(ESC, 0x40);
  // Center + Bold header
  pushCmd(ESC, 0x61, 0x01);
  pushCmd(ESC, 0x45, 0x01);
  for (const l of wrapText(shopName, 32)) pushLine(l);
  pushCmd(ESC, 0x45, 0x00);

  if (shopAddress) {
    for (const l of wrapText(shopAddress, 32)) pushLine(l);
  }
  if (shopPhone) {
    pushLine("Telp: " + shopPhone);
  }

  pushCmd(ESC, 0x61, 0x00);
  pushLine("--------------------------------");
  pushLine(padTwoCols("Nota", receipt.invoiceno));
  pushLine(padTwoCols("Tgl", formatDateID(receipt.createdat)));
  pushLine(padTwoCols("Kasir", receipt.cashiername));
  pushLine(padTwoCols("Bayar", receipt.paymentmethod));
  pushLine("--------------------------------");

  for (const item of receipt.items) {
    for (const l of wrapText(item.productname, 32)) {
      pushLine(l);
    }
    const qtyPrice = `${item.qty} x ${formatNumber(item.sellprice)}`;
    const subStr = formatNumber(item.subtotal);
    pushLine(padTwoCols(qtyPrice, subStr));
  }

  pushLine("--------------------------------");
  pushCmd(ESC, 0x45, 0x01);
  pushLine(padTwoCols("TOTAL", "Rp " + formatNumber(receipt.totalamount)));
  pushCmd(ESC, 0x45, 0x00);
  pushLine(padTwoCols("BAYAR", "Rp " + formatNumber(receipt.paidamount)));
  pushLine(padTwoCols("KEMBALI", "Rp " + formatNumber(receipt.changeamount)));
  pushLine("--------------------------------");

  pushCmd(ESC, 0x61, 0x01);
  for (const l of wrapText(footer, 32)) pushLine(l);
  pushLine("");
  pushLine("");
  pushLine("");

  // Cut (if supported, ignored by tear-bar printers)
  pushCmd(GS, 0x56, 0x00);

  return new Uint8Array(buf);
}

async function sendBytesInChunks(
  char: BluetoothGattCharLike,
  data: Uint8Array
): Promise<void> {
  const chunkSize = 64;
  for (let offset = 0; offset < data.length; offset += chunkSize) {
    const chunk = data.slice(offset, offset + chunkSize);
    if (char.properties?.writeWithoutResponse && char.writeValueWithoutResponse) {
      await char.writeValueWithoutResponse(chunk);
    } else {
      await char.writeValue(chunk);
    }
    await new Promise((r) => setTimeout(r, 25));
  }
}

export async function printThermalBluetooth58mm(
  receipt: ReceiptPrintPayload
): Promise<string> {
  if (!savedDevice?.gatt?.connected || !savedCharacteristic) {
    await connectBluetoothPrinter();
  }
  if (!savedCharacteristic) {
    throw new Error("Printer Bluetooth belum terhubung.");
  }

  try {
    const bytes = buildEscPosBytes(receipt);
    await sendBytesInChunks(savedCharacteristic, bytes);
    return savedDevice?.name || "Printer Thermal 58mm";
  } catch {
    // Reconnect once if GATT dropped
    await connectBluetoothPrinter();
    if (!savedCharacteristic) throw new Error("Koneksi printer terputus.");
    const bytes = buildEscPosBytes(receipt);
    await sendBytesInChunks(savedCharacteristic, bytes);
    return savedDevice?.name || "Printer Thermal 58mm";
  }
}

export async function printTestThermal58mm(): Promise<string> {
  return printThermalBluetooth58mm({
    invoiceno: "TEST-58MM-001",
    createdat: new Date().toISOString(),
    cashiername: "Admin",
    paymentmethod: "TUNAI",
    totalamount: 55000,
    paidamount: 100000,
    changeamount: 45000,
    items: [
      {
        productname: "Oli Mesin Test 1L",
        qty: 1,
        sellprice: 55000,
        subtotal: 55000,
      },
    ],
    shop: {
      shopname: "BENGKEL KARANG LOAR",
      shopaddress: "Tes Koneksi Printer 58mm",
      receiptfooter: "Printer Bluetooth Siap!",
    },
  });
}

export function buildReceiptPlainText(receipt: ReceiptPrintPayload): string {
  const shopName = (receipt.shop?.shopname || "BENGKEL KARANG LOAR").toUpperCase();
  const lines = [
    `*${shopName}*`,
    receipt.shop?.shopaddress || "",
    "--------------------------------",
    `Nota   : ${receipt.invoiceno}`,
    `Tanggal: ${formatDateID(receipt.createdat)}`,
    `Kasir  : ${receipt.cashiername}`,
    `Metode : ${receipt.paymentmethod}`,
    "--------------------------------",
  ];

  for (const item of receipt.items) {
    lines.push(item.productname);
    lines.push(
      `  ${item.qty} x Rp ${formatNumber(item.sellprice)} = Rp ${formatNumber(item.subtotal)}`
    );
  }

  lines.push(
    "--------------------------------",
    `TOTAL   : Rp ${formatNumber(receipt.totalamount)}`,
    `BAYAR   : Rp ${formatNumber(receipt.paidamount)}`,
    `KEMBALI : Rp ${formatNumber(receipt.changeamount)}`,
    "--------------------------------",
    receipt.shop?.receiptfooter || "Terima kasih!"
  );

  return lines.filter(Boolean).join("\n");
}
