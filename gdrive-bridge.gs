/**
 * JEMBATAN UPLOAD FOTO GOOGLE DRIVE - BENGKEL KARANG LOAR
 * -----------------------------------------------------------------------------
 * Cara Pemasangan (Cukup 2 Menit):
 * 1. Buka https://script.google.com lalu klik "New project" (Proyek baru).
 * 2. Hapus semua kode bawaan, lalu tempel (paste) seluruh isi file ini.
 * 3. Klik "Deploy" -> "New deployment" (Deployment baru).
 * 4. Pilih Type: "Web app".
 *    - Description: Bengkel Karang Loar Foto Bridge
 *    - Execute as: "Me" (Email Google Anda)
 *    - Who has access: "Anyone" (Siapa saja)
 * 5. Klik "Deploy", lalu klik "Authorize access" dan izinkan akses Google Drive.
 * 6. Salin URL Web App yang berakhiran `/exec`, lalu tempel di menu
 *    Pengaturan -> Integrasi Google Drive pada aplikasi Bengkel Karang Loar.
 */

var FOLDER_NAME = "BENGKEL KARANG LOAR - FOTO BARANG";

function doGet() {
  return ContentService
    .createTextOutput(JSON.stringify({
      ok: true,
      service: "Bengkel Karang Loar Google Drive Bridge",
      status: "READY"
    }))
    .setMimeType(ContentService.MimeType.JSON);
}

function doPost(e) {
  try {
    var raw = e && e.postData && e.postData.contents ? e.postData.contents : "{}";
    var payload = JSON.parse(raw);

    if (payload.action === "ping") {
      var testFolder = getOrCreateFolder_(FOLDER_NAME);
      return jsonResponse_({
        ok: true,
        message: "Koneksi Google Drive berhasil. Folder siap: " + testFolder.getName()
      });
    }

    var base64Data = payload.base64 || "";
    if (!base64Data) {
      return jsonResponse_({ ok: false, error: "Data gambar kosong." });
    }

    var mimeType = payload.mimeType || "image/jpeg";
    var fileName = payload.fileName || ("sparepart-" + new Date().getTime() + ".jpg");

    var cleanBase64 = base64Data.indexOf(",") !== -1
      ? base64Data.split(",")[1]
      : base64Data;

    var bytes = Utilities.base64Decode(cleanBase64);
    var blob = Utilities.newBlob(bytes, mimeType, fileName);

    var folder = getOrCreateFolder_(FOLDER_NAME);
    var file = folder.createFile(blob);

    // Atur izin agar foto bisa tampil langsung di aplikasi web/HP tanpa login Google
    file.setSharing(DriveApp.Access.ANYONE_WITH_LINK, DriveApp.Permission.VIEW);

    var fileId = file.getId();
    // Endpoint thumbnail Google Drive yang stabil & cepat untuk tag <img>
    var imageUrl = "https://drive.google.com/thumbnail?id=" + fileId + "&sz=w1000";

    return jsonResponse_({
      ok: true,
      fileId: fileId,
      url: imageUrl,
      fileName: file.getName()
    });
  } catch (err) {
    return jsonResponse_({
      ok: false,
      error: err && err.message ? err.message : String(err)
    });
  }
}

function getOrCreateFolder_(name) {
  var folders = DriveApp.getFoldersByName(name);
  if (folders.hasNext()) {
    return folders.next();
  }
  return DriveApp.createFolder(name);
}

function jsonResponse_(obj) {
  return ContentService
    .createTextOutput(JSON.stringify(obj))
    .setMimeType(ContentService.MimeType.JSON);
}
