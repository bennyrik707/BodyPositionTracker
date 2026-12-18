# Body Position Tracker (v0.2.0) - SillyTavern Extension

Extension สำหรับ **SillyTavern** ที่ช่วยติดตามตำแหน่งร่างกาย Posture และสภาพเสื้อผ้าของ NPC ที่กำลังมีปฏิสัมพันธ์โดยตรงกับตัวละครผู้เล่น (Player Character / Awa) แบบเรียลไทม์เบื้องหลัง (Scene Tracking) โดยส่งข้อมูลตำแหน่งกลับเข้า Context ของโมเดลผ่าน **Hidden Prompt Injection** โดยไม่ทำให้ข้อความใน Chat Log เลอะเทอะ

---

## 🌟 คุณสมบัติหลัก (Features)

1. **Active NPC Focused Tracking**:
   - ติดตามเฉพาะ NPC ที่กำลังมีปฏิสัมพันธ์กับตัวละครผู้เล่นเท่านั้น ไม่ติดตาม NPC ทุกคนพร้อมกันเพื่อประหยัด Token และรักษาความแม่นยำ
2. **Auto Scene Tracking**:
   - ทำงานเบื้องหลังอัตโนมัติหลังจาก NPC ตอบข้อความ โดยเรียกใช้ `generateQuietPrompt()` เพื่อประเมินการเปลี่ยนแปลงทางกายภาพ
3. **Per-Chat Data Isolation**:
   - จัดเก็บข้อมูลแยกตามแชทอย่างปลอดภัยใน `chatMetadata`
   - รักษาสภาพล่าสุดไว้ตลอดบทสนทนา จนกว่าจะมีเหตุการณ์เปลี่ยนแปลงเกิดขึ้นจริงในฉาก
4. **Hidden Prompt Injection**:
   - แทรกข้อมูล Tracker เข้า Context ของโมเดลโดยอัตโนมัติผ่าน SillyTavern API (`setExtensionPrompt()`)
   - ข้อมูลซ่อนอยู่ในระบบ ไม่ปรากฏเป็นข้อความในบทสนทนา RP ปกติ
   - สามารถเปิด-ปิดระบบ Injection ได้ตลอดเวลาจากหน้าตั้งค่า
5. **Strict Continuity & Plausibility Rules**:
   - **ห้าม** เขียนหรือติดตามการกระทำ/ความคิด/คำพูดของตัวละครผู้เล่น (Awa)
   - **ห้าม** มโนหรือเดาตำแหน่งที่ไม่ได้เกิดขึ้นจริงในฉาก
   - ยึดหลักความสมเหตุสมผลทางกายภาพ และความต่อเนื่องของท่าทาง/เสื้อผ้า/สิ่งของที่ถืออยู่
6. **Full Control UI**:
   - สวิตช์เปิด/ปิด **Auto Tracking**
   - สวิตช์เปิด/ปิด **Hidden Prompt Injection**
   - ปุ่ม **View Tracker** ดูข้อมูลตำแหน่งปัจจุบัน พร้อมปุ่ม Copy และ Manual Refresh
   - ปุ่ม **Refresh Tracker** สั่งอัปเดตข้อมูลด้วยตัวเองทันที
   - ปุ่ม **Clear Current Chat** ล้างข้อมูล Tracker ของแชทปัจจุบัน

---

## 📋 รูปแบบโครงสร้างข้อมูล Tracker

```text
==={{char}} Body Position Tracker===
Overall position & state of clothing: [สรุปท่าทางหลัก ท่าทางนั่ง/ยืน และสภาพเสื้อผ้า]
Head: [ทิศทางที่หัน ศิลปะสีหน้า แว่นตา/หมวก]
Left arm/hand: [ตำแหน่ง แขน/มือ สิ่งของที่ถือ]
Right arm/hand: [ตำแหน่ง แขน/มือ สิ่งของที่ถือ]
Torso/chest/back: [ความเอียง ลำตัว เสื้อผ้าท่อนบน]
Left leg/foot: [ท่าทางการวางขา รองเท้า]
Right leg/foot: [ท่าทางการวางขา รองเท้า]
===END {{char}} Body Position Tracker===
```

---

## 🛠️ วิธีการติดตั้ง (Installation Guide)

### วิธีที่ 1: ติดตั้งผ่าน Zip File (แนะนำ)
1. ดาวน์โหลดไฟล์ `BodyPositionTracker-0.2.0.zip`
2. แตกไฟล์ ZIP จะได้โฟลเดอร์ `BodyPositionTracker`
3. นำโฟลเดอร์ `BodyPositionTracker` ไปวางในไดเรกทอรีของ SillyTavern:
   - **โฟลเดอร์ User Data (แนะนำ):**
     `SillyTavern/data/default-user/extensions/BodyPositionTracker`
   - **หรือ Third-party Extensions:**
     `SillyTavern/public/scripts/extensions/third-party/BodyPositionTracker`
4. รีโหลดหน้าเว็บ SillyTavern (Refresh Browser F5)
5. เปิดแท็บ **Extensions (ไอคอนปลั๊กไฟ)** ด้านบนของ SillyTavern จะพบส่วนตั้งค่า **Body Position Tracker (v0.2.0)**

---

## ⚙️ หน้าการตั้งค่า (Settings Usage)

เปิดแท็บ Extensions ใน SillyTavern แล้วเลื่อนหา **Body Position Tracker (v0.2.0)**:
- **Auto Tracking**: ติ๊กถูกเพื่อให้อัปเดตตำแหน่งอัตโนมัติทุกครั้งที่ NPC ตอบข้อความ
- **Hidden Prompt Injection**: ติ๊กถูกเพื่อให้ระบบนำตำแหน่งร่างกายล่าสุดส่งให้ AI รับรู้ใน Context เบื้องหลัง
- **View Tracker**: คลิกเพื่อเปิดหน้าต่างป๊อปอัพดูตำแหน่งร่างกายปัจจุบันของ NPC ในแชทนี้
- **Refresh Tracker**: คลิกเพื่อบังคับให้ AI วิเคราะห์ฉากล่าสุดและอัปเดต Tracker ทันที
- **Clear Current Chat**: คลิกเมื่อต้องการรีเซ็ตข้อมูลตำแหน่งร่างกายของแชทนี้ใหม่ทั้งหมด

---

## 💡 หมายเหตุทางเทคนิค (Technical Notes)

- **การใช้ Background API Call**: ระบบ Auto Tracking และ Refresh Tracker มีการส่งคำขอประมวลผลสั้นๆ ไปยัง LLM เบื้องหลัง (Background `generateQuietPrompt`) เพื่อประเมินฉาก ซึ่งไม่มีผลกระทบต่อ Chat Array ในหน้าจอปกติ
- **ความเร็วในการตอบ**: หากใช้โมเดลขนาดใหญ่หรือ API ที่มี Latency สูง การประมวลผลเบื้องหลังจะทำงานแบบ Asynchronous โดยไม่บล็อกการพิมพ์ข้อความของผู้เล่น
