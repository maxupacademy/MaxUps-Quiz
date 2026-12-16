# คู่มือตั้งค่า Remote Compile & Push บน GitHub สำหรับ MaxUps Quiz (สร้าง Service Account ใหม่ของตัวเอง)

เมื่อตั้งค่าตามคู่มือนี้เสร็จ คุณสามารถกด **Compile ข้อสอบสดจาก Google Sheets แล้ว Push ขึ้น GitHub ได้จากหน้าเว็บ GitHub Actions** โดยไม่ต้องเปิดคอมพิวเตอร์ (ระบบจะแยกข้อสอบเป็นไฟล์ย่อยใต้ `data/maxup/*.js` ให้อัตโนมัติ)

---

## ขั้นตอนที่ 1: สร้าง Google Cloud Project & เปิดใช้งาน Google Sheets API (ทำครั้งเดียว)
1. เปิด [Google Cloud Console](https://console.cloud.google.com/) ด้วยบัญชี Google ที่ใช้ดูแลชีต `MaxUps QUIZ`
2. คลิกเมนูเลือกโปรเจกต์ด้านบน → **New Project**
   - ตั้งชื่อ เช่น `maxup-quiz-compiler` → กด **Create**
3. เลือกโปรเจกต์ `maxup-quiz-compiler` ที่เพิ่งสร้าง แล้วเปิดเมนู **APIs & Services → Library**
4. ค้นหา **`Google Sheets API`** → กด **Enable**

---

## ขั้นตอนที่ 2: สร้าง Service Account และดาวน์โหลดไฟล์ JSON Key (`GCP_SA_KEY`)
1. ไปที่ **IAM & Admin → Service Accounts** (หรือเข้าผ่านเมนูซ้าย) → กด **+ CREATE SERVICE ACCOUNT**
2. ตั้งชื่อ Service Account เช่น `maxup-quiz-bot` → กด **Create and Continue** → กด **Done**
3. คลิกเข้าไปที่อีเมล Service Account ที่เพิ่งสร้าง (เช่น `maxup-quiz-bot@maxup-quiz-compiler.iam.gserviceaccount.com`)
   - **คัดลอกอีเมลนี้เก็บไว้** สำหรับใช้ Share ชีตในขั้นตอนถัดไป
4. ไปที่แท็บ **Keys** → **Add Key → Create new key** → เลือก **JSON** → กด **Create**
5. ระบบจะดาวน์โหลดไฟล์ `.json` ลงเครื่อง (**ห้าม Commit ไฟล์นี้ขึ้น GitHub เด็ดขาด** — `.gitignore` กันไว้ให้แล้ว)

---

## ขั้นตอนที่ 3: Share Google Sheet ให้ Service Account อ่านได้
1. เปิด Google Sheet ของ MaxUps Quiz:  
   `https://docs.google.com/spreadsheets/d/1gTkKAz62B4-RpExxngYxj1m0vmOY0Vz6AfYejxphPtA/edit`
2. กดปุ่ม **Share (แชร์)** มุมขวาบน
3. วางอีเมลของ Service Account (`maxup-quiz-bot@...iam.gserviceaccount.com`)
4. ตั้งสิทธิ์เป็น **Viewer (ผู้มีสิทธิ์อ่าน)** (ไม่ต้องติ๊ก Notify people) → กด **Share**

---

## ขั้นตอนที่ 4: ใส่ JSON Key ลงใน GitHub Repository Secret
1. เปิด GitHub Repo: `https://github.com/maxupacademy/MaxUps-Quiz`
2. ไปที่ **Settings → Secrets and variables → Actions**
3. กด **New repository secret**
   - **Name:** `GCP_SA_KEY`
   - **Secret:** เปิดไฟล์ `.json` ที่ดาวน์โหลดมาด้วย Notepad แล้ว **Copy ข้อความทั้งหมดในไฟล์ JSON** มาวางลงไป
4. กด **Add secret**

---

## ขั้นตอนที่ 5: วิธีสั่ง Remote Compile & Push จากหน้าเว็บ GitHub
1. เข้าแท็บ **Actions** ใน GitHub Repo → เลือก Workflow ชื่อ **`Compile MaxUp Quiz`**
2. กดปุ่ม **Run workflow**
3. เลือกตัวกรองที่ต้องการ:
   - `subject`: เลือก `ALL` หรือเฉพาะวิชา (`คณิตศาสตร์`, `ฟิสิกส์`, `เคมี`, `ชีววิทยา`, `วิทย์โลกฯ`)
   - `level`: `ALL`, `ม.ต้น`, หรือ `ม.ปลาย`
   - `exam_set`: `ALL`, `aksorn`, `mock`, `ipst`, `other`
   - `publish`:
     - **ไม่ติ๊ก** = ตรวจเช็กข้อมูลจาก Google Sheet อย่างเดียว (Dry Check)
     - **ติ๊กถูก** = Compile แยกไฟล์ Chunk ลง `data/maxup/` + อัปเดต `quiz-data-offline.js` + Commit & Push ขึ้น `main` ทันที!

---

## วิธีรันจากเครื่อง PC โดยตรง (ไม่ผ่าน Actions)
- กดดับเบิลคลิก **`Compile_Bank.bat`** เพื่อเลือก Compile เฉพาะวิชา/ทั้งหมด (รองรับทั้งโหมด Offline JSON และ Google Sheets)
- กดดับเบิลคลิก **`Push_to_GitHub.bat`** เพื่อดึงจาก Google Sheets → Compile แยก Chunk → Commit & Push ขึ้น GitHub ในคลิกเดียว
