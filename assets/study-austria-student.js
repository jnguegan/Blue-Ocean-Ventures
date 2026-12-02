// Client Dashboard › Study in Austria — student profile, documents, free preview, report request and report.
// Tables: bov_at_students, bov_at_student_docs (own rows only); RPC bov_at_my_preview; bucket study-austria/<user id>/…
const FN = 'https://tzpbdfbedwmawmpygwpx.supabase.co/functions/v1/bov-study-austria';
const BUCKET = 'study-austria';
const esc = s => String(s ?? '').replace(/[&<>"']/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
const FIELDS = ['Engineering Sciences', 'Social and Economic Sciences', 'Natural Sciences', 'Humanities', 'Medicine/Healthcare', 'Art Studies', 'Law', 'Theological Studies'];
const CITIES = ['Wien', 'Graz', 'Linz', 'Salzburg', 'Innsbruck', 'Klagenfurt', 'Leoben', 'Krems an der Donau', 'St. Pölten', 'Wiener Neustadt', 'Dornbirn', 'Villach'];
const COUNTRIES = ['RU', 'KZ', 'UZ', 'KG', 'TJ', 'TM', 'BY', 'UA', 'AM', 'AZ', 'GE', 'MD', 'MN', 'OTHER'];
const LEVELS = ['none', 'A1', 'A2', 'B1', 'B2', 'C1', 'C2'];
const SUBJECTS = ['math', 'physics', 'chemistry', 'biology', 'informatics', 'native_language', 'foreign_language', 'history', 'geography'];
const DOCS = ['certificate', 'transcript', 'national_exam', 'degree', 'degree_transcript', 'language_certificate', 'cv', 'passport', 'other'];
const L = {
 en: { title: 'Study in Austria', intro: 'Tell us about your education and what you want to study. We match you against more than 1,900 Austrian degree programmes and their admission rules.',
  gr: 'Your final grades (from your transcript)', gr_p: 'Enter the final grade for each subject you studied in the last two school years. Leave empty if you did not study it. We check them against your uploaded transcript.', scale: 'Grading scale', sc: { 5: '5-point (5 = best)', 10: '10-point', 12: '12-point', 100: '100 %' },
  sub: { math: 'Mathematics', physics: 'Physics', chemistry: 'Chemistry', biology: 'Biology', informatics: 'Computer science', native_language: 'Native language & literature', foreign_language: 'Foreign language (English, German…)', history: 'History', geography: 'Geography' },
  edit: 'Edit my profile', sum: 'Your profile', grades_req: 'Please enter at least 3 grades from your transcript.', req_doc: 'required',
  needs: { profile: 'Save your profile first.', certificate: 'Upload your school-leaving certificate (or your degree) to see your preview.', transcript: 'Upload your transcript of grades to see your preview.', grades: 'Enter your grades in your profile to see your preview.' },
  t_strong: 'strong match', t_cond: 'possible with conditions', t_unl: 'unlikely (selective, weak grades)', t_np: 'not possible (too many supplementary exams)', cities_first: 'Your preferred cities are shown first in the report.',
  st: { draft: 'Profile not finished', submitted: 'Profile saved', payment_pending: 'Report requested · payment to be arranged', paid: 'Payment received · report in preparation', released: 'Your report is ready', closed: 'Closed' },
  s1: '1 · Your profile', s2: '2 · Your documents', s3: '3 · Your free preview', s4: 'Your personal admission report',
  you: 'About you', full_name: 'Full name', phone: 'Phone / WhatsApp / Telegram', nationality: 'Nationality', dob: 'Date of birth',
  school: 'School-leaving certificate', cc: 'Country that issued your certificate', ctype: 'Type of certificate', years: 'Years of school', cyear: 'Year obtained', avg: 'Average grade', nexam: 'National exam results (EGE, UNT, NMT…)',
  ct: { attestat: 'Attestat / general secondary school', lyceum: 'Academic lyceum', college: 'College / vocational school', ib: 'IB / A-levels / other international', other: 'Other' },
  uni: 'University study', uyears: 'Completed years at university', ufield: 'Field of study', dlevel: 'Highest degree completed', dfield: 'Field of that degree',
  dl: { none: 'None yet', bachelor: "Bachelor's / Specialist", master: "Master's", doctorate: 'Doctorate' },
  langs: 'Languages', de: 'German level', en: 'English level', certs: 'Language certificates (e.g. ÖSD B1, IELTS 6.5)', prep: 'I am willing to attend the University Preparation Programme (German course, up to 4 semesters) if needed', none: 'None',
  want: 'What you want to study', tlevel: 'Level', tl: { bachelor: "Bachelor's", master: "Master's", phd: 'PhD / Doctorate' }, tfields: 'Fields (choose any, or none for all)', cities: 'Preferred cities (optional)', start: 'When do you want to start?', interests: 'Subjects you are interested in', notes: 'Anything else?',
  fd: { 'Engineering Sciences': 'Engineering & IT', 'Social and Economic Sciences': 'Business, economics, social sciences', 'Natural Sciences': 'Natural sciences', Humanities: 'Humanities & languages', 'Medicine/Healthcare': 'Health sciences', 'Art Studies': 'Arts & music', Law: 'Law', 'Theological Studies': 'Theology' },
  save: 'Save my profile', saved: 'Saved ✓', req: 'Please fill in the certificate country, years of school and the level you want.',
  dk: { certificate: 'School-leaving certificate (attestat)', transcript: 'Transcript of grades (supplement)', national_exam: 'National exam results (EGE / UNT / NMT)', degree: 'University degree (diploma)', degree_transcript: 'University transcript', language_certificate: 'Language certificate', cv: 'CV', passport: 'Passport', other: 'Other document' },
  up: 'Upload', upd: 'Uploading…', del: 'Remove', ftypes: 'PDF, Word or photos, up to 10 MB. Scans of the originals are fine for now.',
  pv_filt: 'Filtered by', pv_clear: 'untick the cities in your profile to see all of Austria', pv_none: 'Save your profile to see how many programmes match you.', pv_total: 'programmes match your profile', pv_inst: 'universities and colleges', pv_direct: 'direct admission', pv_cond: 'admission with conditions (supplementary exams or German)', pv_ent: 'with an entrance test or interview', pv_en: 'taught fully or partly in English', pv_field: 'By field', pv_city: 'By city',
  buy_h: 'Get your full report — €100', buy_p: 'The universities and programmes that match you, the admission links, your document checklist, deadlines and the steps to follow.', buy: 'Request my full report (€100)', buy_need: 'Upload at least your certificate or degree first.',
  pend_h: 'Payment to be arranged', pend_p: 'Thank you. We have received your request and will contact you by email with the payment details. Your report will appear here as soon as the payment is received.',
  paid_p: 'Thank you, your payment has been received. Your report is being prepared and will appear here shortly.',
  r_gen: 'Prepared on', r_note: 'Note from our team', r_rule: 'Your certificate', r_check: 'Your document checklist', r_progs: 'Programmes that match you', r_apply: 'Admission / apply', r_curr: 'Curriculum', r_print: 'Download / print as PDF',
  tier: { strong: 'Strong match', conditional: 'Possible with conditions', unlikely: 'Unlikely — selective programme' },
  check: ['School-leaving certificate and transcript — with the required legalisation', 'National exam results (if your country has one)', 'Certified translation into German or English of every document', 'Passport', 'Language certificate (German or English) if you have one', 'University transcripts and diploma, if you studied'],
  disc: 'Based on the published requirements and your documents. Admission is not guaranteed; each university makes its own decision. Always check the deadline on the university page.' },
 ru: { title: 'Учёба в Австрии', intro: 'Расскажите о своём образовании и о том, что хотите изучать. Мы сопоставим ваш профиль с более чем 1 900 программами австрийских вузов и их правилами приёма.',
  gr: 'Итоговые оценки (из приложения к аттестату)', gr_p: 'Укажите итоговую оценку по каждому предмету, который вы изучали в последние два года школы. Оставьте пустым, если не изучали. Мы сверим оценки с загруженным приложением.', scale: 'Шкала оценок', sc: { 5: '5-балльная (5 = лучшая)', 10: '10-балльная', 12: '12-балльная', 100: '100 %' },
  sub: { math: 'Математика', physics: 'Физика', chemistry: 'Химия', biology: 'Биология', informatics: 'Информатика', native_language: 'Родной язык и литература', foreign_language: 'Иностранный язык (английский, немецкий…)', history: 'История', geography: 'География' },
  edit: 'Изменить профиль', sum: 'Ваш профиль', grades_req: 'Укажите хотя бы 3 оценки из приложения к аттестату.', req_doc: 'обязательно',
  needs: { profile: 'Сначала сохраните профиль.', certificate: 'Загрузите аттестат (или диплом), чтобы увидеть результат.', transcript: 'Загрузите приложение с оценками, чтобы увидеть результат.', grades: 'Укажите оценки в профиле, чтобы увидеть результат.' },
  t_strong: 'хорошее соответствие', t_cond: 'возможно с условиями', t_unl: 'маловероятно (конкурсный отбор, слабые оценки)', t_np: 'невозможно (слишком много доп. экзаменов)', cities_first: 'Предпочитаемые города будут показаны в отчёте первыми.',
  st: { draft: 'Профиль не заполнен', submitted: 'Профиль сохранён', payment_pending: 'Отчёт запрошен · оплата будет согласована', paid: 'Оплата получена · отчёт готовится', released: 'Ваш отчёт готов', closed: 'Закрыто' },
  s1: '1 · Ваш профиль', s2: '2 · Ваши документы', s3: '3 · Бесплатный предварительный результат', s4: 'Ваш персональный отчёт о поступлении',
  you: 'О вас', full_name: 'ФИО', phone: 'Телефон / WhatsApp / Telegram', nationality: 'Гражданство', dob: 'Дата рождения',
  school: 'Аттестат', cc: 'Страна выдачи аттестата', ctype: 'Тип документа', years: 'Лет обучения в школе', cyear: 'Год получения', avg: 'Средний балл', nexam: 'Результаты госэкзаменов (ЕГЭ, ЕНТ, НМТ…)',
  ct: { attestat: 'Аттестат / общеобразовательная школа', lyceum: 'Академический лицей', college: 'Колледж / профессиональное училище', ib: 'IB / A-levels / другой международный', other: 'Другое' },
  uni: 'Учёба в университете', uyears: 'Законченных курсов в университете', ufield: 'Направление обучения', dlevel: 'Высшая полученная степень', dfield: 'Направление этой степени',
  dl: { none: 'Пока нет', bachelor: 'Бакалавр / специалист', master: 'Магистр', doctorate: 'Кандидат / доктор наук' },
  langs: 'Языки', de: 'Уровень немецкого', en: 'Уровень английского', certs: 'Языковые сертификаты (например, ÖSD B1, IELTS 6.5)', prep: 'Я готов(а) пройти подготовительную программу (курс немецкого до 4 семестров), если нужно', none: 'Нет',
  want: 'Что вы хотите изучать', tlevel: 'Уровень', tl: { bachelor: 'Бакалавриат', master: 'Магистратура', phd: 'Докторантура (PhD)' }, tfields: 'Направления (выберите или оставьте пустым для всех)', cities: 'Предпочитаемые города (необязательно)', start: 'Когда хотите начать?', interests: 'Интересующие специальности', notes: 'Что-нибудь ещё?',
  fd: { 'Engineering Sciences': 'Инженерия и ИТ', 'Social and Economic Sciences': 'Бизнес, экономика, социальные науки', 'Natural Sciences': 'Естественные науки', Humanities: 'Гуманитарные науки и языки', 'Medicine/Healthcare': 'Науки о здоровье', 'Art Studies': 'Искусство и музыка', Law: 'Право', 'Theological Studies': 'Теология' },
  save: 'Сохранить профиль', saved: 'Сохранено ✓', req: 'Укажите страну аттестата, количество лет в школе и желаемый уровень.',
  dk: { certificate: 'Аттестат', transcript: 'Приложение с оценками', national_exam: 'Результаты госэкзаменов (ЕГЭ / ЕНТ / НМТ)', degree: 'Диплом о высшем образовании', degree_transcript: 'Приложение к диплому', language_certificate: 'Языковой сертификат', cv: 'Резюме (CV)', passport: 'Паспорт', other: 'Другой документ' },
  up: 'Загрузить', upd: 'Загрузка…', del: 'Удалить', ftypes: 'PDF, Word или фото, до 10 МБ. Пока достаточно сканов оригиналов.',
  pv_filt: 'Фильтр', pv_clear: 'снимите отметки с городов в профиле, чтобы увидеть всю Австрию', pv_none: 'Сохраните профиль, чтобы увидеть, сколько программ вам подходит.', pv_total: 'программ подходит вашему профилю', pv_inst: 'университетов и вузов', pv_direct: 'прямое зачисление', pv_cond: 'зачисление с условиями (доп. экзамены или немецкий)', pv_ent: 'со вступительным тестом или собеседованием', pv_en: 'полностью или частично на английском', pv_field: 'По направлению', pv_city: 'По городу',
  buy_h: 'Получите полный отчёт — 100 €', buy_p: 'Подходящие университеты и программы, ссылки для подачи заявления, список документов, сроки и порядок действий.', buy: 'Запросить полный отчёт (100 €)', buy_need: 'Сначала загрузите хотя бы аттестат или диплом.',
  pend_h: 'Оплата будет согласована', pend_p: 'Спасибо. Мы получили ваш запрос и свяжемся с вами по электронной почте, чтобы сообщить реквизиты для оплаты. Отчёт появится здесь сразу после поступления оплаты.',
  paid_p: 'Спасибо, оплата получена. Ваш отчёт готовится и скоро появится здесь.',
  r_gen: 'Подготовлен', r_note: 'Комментарий нашей команды', r_rule: 'Ваш аттестат', r_check: 'Список документов', r_progs: 'Подходящие программы', r_apply: 'Приём / подать заявление', r_curr: 'Учебный план', r_print: 'Скачать / распечатать PDF',
  tier: { strong: 'Хорошее соответствие', conditional: 'Возможно с условиями', unlikely: 'Маловероятно — конкурсный отбор' },
  check: ['Аттестат и приложение с оценками — с необходимой легализацией', 'Результаты госэкзаменов (если есть в вашей стране)', 'Заверенный перевод каждого документа на немецкий или английский', 'Паспорт', 'Языковой сертификат (немецкий или английский), если есть', 'Академическая справка и диплом, если вы учились в вузе'],
  disc: 'На основе опубликованных требований и ваших документов. Поступление не гарантировано; решение принимает каждый университет. Всегда проверяйте сроки на странице университета.' },
 de: { title: 'Studieren in Österreich', intro: 'Erzählen Sie uns von Ihrer Ausbildung und was Sie studieren möchten. Wir gleichen Ihr Profil mit über 1.900 österreichischen Studien und deren Zulassungsregeln ab.',
  gr: 'Ihre Abschlussnoten (aus dem Notenblatt)', gr_p: 'Geben Sie die Abschlussnote für jedes Fach an, das Sie in den letzten zwei Schuljahren hatten. Leer lassen, wenn nicht belegt. Wir prüfen die Noten anhand Ihres hochgeladenen Notenblatts.', scale: 'Notenskala', sc: { 5: '5er-Skala (5 = beste)', 10: '10er-Skala', 12: '12er-Skala', 100: '100 %' },
  sub: { math: 'Mathematik', physics: 'Physik', chemistry: 'Chemie', biology: 'Biologie', informatics: 'Informatik', native_language: 'Muttersprache & Literatur', foreign_language: 'Fremdsprache (Englisch, Deutsch…)', history: 'Geschichte', geography: 'Geografie' },
  edit: 'Profil bearbeiten', sum: 'Ihr Profil', grades_req: 'Bitte geben Sie mindestens 3 Noten aus Ihrem Notenblatt an.', req_doc: 'erforderlich',
  needs: { profile: 'Speichern Sie zuerst Ihr Profil.', certificate: 'Laden Sie Ihr Reifezeugnis (oder Ihren Abschluss) hoch, um die Vorschau zu sehen.', transcript: 'Laden Sie Ihr Notenblatt hoch, um die Vorschau zu sehen.', grades: 'Geben Sie Ihre Noten im Profil an, um die Vorschau zu sehen.' },
  t_strong: 'sehr passend', t_cond: 'möglich mit Auflagen', t_unl: 'unwahrscheinlich (Auswahlverfahren, schwache Noten)', t_np: 'nicht möglich (zu viele Ergänzungsprüfungen)', cities_first: 'Ihre bevorzugten Städte stehen im Bericht an erster Stelle.',
  st: { draft: 'Profil nicht vollständig', submitted: 'Profil gespeichert', payment_pending: 'Bericht angefragt · Zahlung wird vereinbart', paid: 'Zahlung erhalten · Bericht in Vorbereitung', released: 'Ihr Bericht ist fertig', closed: 'Abgeschlossen' },
  s1: '1 · Ihr Profil', s2: '2 · Ihre Dokumente', s3: '3 · Ihre kostenlose Vorschau', s4: 'Ihr persönlicher Zulassungsbericht',
  you: 'Über Sie', full_name: 'Vollständiger Name', phone: 'Telefon / WhatsApp / Telegram', nationality: 'Staatsangehörigkeit', dob: 'Geburtsdatum',
  school: 'Reifezeugnis', cc: 'Ausstellungsland des Zeugnisses', ctype: 'Art des Zeugnisses', years: 'Schuljahre', cyear: 'Jahr des Abschlusses', avg: 'Notendurchschnitt', nexam: 'Ergebnisse der nationalen Prüfung (EGE, UNT, NMT…)',
  ct: { attestat: 'Attestat / allgemeinbildende Schule', lyceum: 'Akademisches Lyzeum', college: 'College / Berufsschule', ib: 'IB / A-Levels / andere internationale', other: 'Andere' },
  uni: 'Universitätsstudium', uyears: 'Abgeschlossene Studienjahre', ufield: 'Studienrichtung', dlevel: 'Höchster Abschluss', dfield: 'Fachrichtung des Abschlusses',
  dl: { none: 'Noch keiner', bachelor: 'Bachelor / Spezialist', master: 'Master', doctorate: 'Doktorat' },
  langs: 'Sprachen', de: 'Deutschniveau', en: 'Englischniveau', certs: 'Sprachzertifikate (z. B. ÖSD B1, IELTS 6.5)', prep: 'Ich bin bereit, bei Bedarf den Vorstudienlehrgang zu besuchen (Deutschkurs, bis zu 4 Semester)', none: 'Keine',
  want: 'Was Sie studieren möchten', tlevel: 'Niveau', tl: { bachelor: 'Bachelor', master: 'Master', phd: 'Doktorat / PhD' }, tfields: 'Fachgebiete (beliebig auswählen oder leer lassen für alle)', cities: 'Bevorzugte Städte (optional)', start: 'Wann möchten Sie beginnen?', interests: 'Fächer, die Sie interessieren', notes: 'Sonstiges?',
  fd: { 'Engineering Sciences': 'Technik & IT', 'Social and Economic Sciences': 'Wirtschaft & Sozialwissenschaften', 'Natural Sciences': 'Naturwissenschaften', Humanities: 'Geisteswissenschaften & Sprachen', 'Medicine/Healthcare': 'Gesundheitswissenschaften', 'Art Studies': 'Kunst & Musik', Law: 'Recht', 'Theological Studies': 'Theologie' },
  save: 'Profil speichern', saved: 'Gespeichert ✓', req: 'Bitte Ausstellungsland, Schuljahre und gewünschtes Niveau angeben.',
  dk: { certificate: 'Reifezeugnis (Attestat)', transcript: 'Notenblatt', national_exam: 'Ergebnisse der nationalen Prüfung (EGE / UNT / NMT)', degree: 'Hochschulabschluss (Diplom)', degree_transcript: 'Studienerfolgsnachweis', language_certificate: 'Sprachzertifikat', cv: 'Lebenslauf', passport: 'Reisepass', other: 'Anderes Dokument' },
  up: 'Hochladen', upd: 'Wird hochgeladen…', del: 'Entfernen', ftypes: 'PDF, Word oder Fotos, bis 10 MB. Scans der Originale genügen vorerst.',
  pv_filt: 'Gefiltert nach', pv_clear: 'entfernen Sie die Städte in Ihrem Profil, um ganz Österreich zu sehen', pv_none: 'Speichern Sie Ihr Profil, um zu sehen, wie viele Studien passen.', pv_total: 'Studien passen zu Ihrem Profil', pv_inst: 'Universitäten und Hochschulen', pv_direct: 'direkte Zulassung', pv_cond: 'Zulassung mit Auflagen (Ergänzungsprüfungen oder Deutsch)', pv_ent: 'mit Aufnahmetest oder Gespräch', pv_en: 'ganz oder teilweise auf Englisch', pv_field: 'Nach Fachgebiet', pv_city: 'Nach Stadt',
  buy_h: 'Ihr vollständiger Bericht — 100 €', buy_p: 'Die passenden Hochschulen und Studien, die Bewerbungslinks, Ihre Dokumenten-Checkliste, Fristen und die nächsten Schritte.', buy: 'Vollständigen Bericht anfragen (100 €)', buy_need: 'Laden Sie zuerst mindestens Ihr Reifezeugnis oder Ihren Abschluss hoch.',
  pend_h: 'Zahlung wird vereinbart', pend_p: 'Vielen Dank. Wir haben Ihre Anfrage erhalten und melden uns per E-Mail mit den Zahlungsdetails. Ihr Bericht erscheint hier, sobald die Zahlung eingegangen ist.',
  paid_p: 'Vielen Dank, Ihre Zahlung ist eingegangen. Ihr Bericht wird vorbereitet und erscheint in Kürze hier.',
  r_gen: 'Erstellt am', r_note: 'Hinweis unseres Teams', r_rule: 'Ihr Zeugnis', r_check: 'Ihre Dokumenten-Checkliste', r_progs: 'Passende Studien', r_apply: 'Zulassung / Bewerbung', r_curr: 'Curriculum', r_print: 'Als PDF herunterladen / drucken',
  tier: { strong: 'Sehr passend', conditional: 'Möglich mit Auflagen', unlikely: 'Unwahrscheinlich — Auswahlverfahren' },
  check: ['Reifezeugnis und Notenblatt — mit der vorgeschriebenen Beglaubigung', 'Ergebnisse der nationalen Prüfung (falls vorhanden)', 'Beglaubigte Übersetzung jedes Dokuments ins Deutsche oder Englische', 'Reisepass', 'Sprachzertifikat (Deutsch oder Englisch), falls vorhanden', 'Studienerfolgsnachweis und Diplom, falls Sie studiert haben'],
  disc: 'Auf Grundlage der veröffentlichten Voraussetzungen und Ihrer Dokumente. Die Zulassung ist nicht garantiert; jede Hochschule entscheidet selbst. Prüfen Sie immer die Frist auf der Seite der Hochschule.' },
};
const CN = { RU: 'Россия / Russia', KZ: 'Қазақстан / Kazakhstan', UZ: 'Oʻzbekiston / Uzbekistan', KG: 'Кыргызстан / Kyrgyzstan', TJ: 'Тоҷикистон / Tajikistan', TM: 'Türkmenistan', BY: 'Беларусь / Belarus', UA: 'Україна / Ukraine', AM: 'Հայաստան / Armenia', AZ: 'Azərbaycan / Azerbaijan', GE: 'საქართველო / Georgia', MD: 'Moldova', MN: 'Монгол / Mongolia', OTHER: '— Other / Другая —' };
const CSS = `
#stuRoot .s-card{background:#fff;border:1px solid var(--line,#dbe5ef);border-radius:14px;padding:20px;margin:0 0 16px}
#stuRoot h2{color:var(--navy,#102d55);font-size:19px;margin:0 0 6px}#stuRoot h3{color:var(--navy,#102d55);font-size:15px;margin:18px 0 6px}
#stuRoot .g2{display:grid;grid-template-columns:1fr 1fr;gap:4px 16px}#stuRoot .g3{display:grid;grid-template-columns:repeat(3,1fr);gap:4px 16px}
#stuRoot .chips{display:flex;flex-wrap:wrap;gap:6px;margin-top:4px}#stuRoot .chips label{display:flex;gap:6px;align-items:center;margin:0;font-weight:600;font-size:13.5px;border:1px solid var(--line,#dbe5ef);border-radius:999px;padding:6px 11px;cursor:pointer;color:var(--ink)}
#stuRoot .chips input{width:auto;margin:0}#stuRoot .chips label:has(input:checked){border-color:var(--blue,#1767c9);background:#eef5ff}
#stuRoot .top{display:flex;justify-content:space-between;gap:12px;flex-wrap:wrap;align-items:center}
#stuRoot .pill{display:inline-block;border-radius:999px;padding:4px 11px;font-size:12.5px;font-weight:800;background:#eef3f8;color:#3a5574}#stuRoot .pill.go{background:#e9f7ee;color:#1b5e33}#stuRoot .pill.wait{background:#fff8e6;color:#6b4b00}
#stuRoot .big{font:800 44px/1 system-ui;color:var(--navy,#102d55)}
#stuRoot .kp{display:grid;grid-template-columns:repeat(4,1fr);gap:10px;margin:12px 0}#stuRoot .kp div{border:1px solid var(--line,#dbe5ef);border-radius:12px;padding:12px}#stuRoot .kp b{display:block;font-size:24px;color:var(--navy,#102d55)}#stuRoot .kp span{font-size:12.5px;color:var(--muted,#607288)}
#stuRoot .bar{display:grid;grid-template-columns:minmax(110px,40%) 1fr 40px;gap:8px;align-items:center;font-size:13.5px;margin:5px 0}#stuRoot .bar i{display:block;height:12px;background:var(--blue,#1767c9);border-radius:0 3px 3px 0;min-width:2px}#stuRoot .bar s{background:#eef3f8;border-radius:3px;text-decoration:none}
#stuRoot .buy{background:linear-gradient(135deg,#0f2d55,#1767c9);color:#fff;border-radius:14px;padding:22px;display:flex;justify-content:space-between;gap:16px;align-items:center;flex-wrap:wrap}
#stuRoot .buy h2{color:#fff}#stuRoot .buy .btn{background:#fff;color:var(--navy,#102d55)}
#stuRoot .prog{border:1px solid var(--line,#dbe5ef);border-radius:12px;padding:12px 14px;margin:8px 0}#stuRoot .prog b{color:var(--navy,#102d55)}#stuRoot .prog ul{margin:6px 0 0;padding-left:18px;font-size:13.5px;color:#5b4b00}
#stuRoot .doc{display:flex;justify-content:space-between;gap:10px;align-items:center;flex-wrap:wrap;border:1px solid var(--line,#dbe5ef);border-radius:10px;padding:9px 12px;margin:6px 0;font-size:14px}
#stuRoot .lang{display:flex;gap:4px}#stuRoot .lang button{border:1px solid var(--line,#dbe5ef);background:#fff;border-radius:7px;padding:4px 9px;font:700 12.5px system-ui;cursor:pointer;color:var(--muted)}#stuRoot .lang button[aria-pressed=true]{background:var(--navy,#102d55);color:#fff;border-color:var(--navy,#102d55)}
@media(max-width:820px){#stuRoot .g2,#stuRoot .g3,#stuRoot .kp{grid-template-columns:1fr 1fr}}
@media print{header,.tabs,#stuRoot .noprint,#stuRoot .lang{display:none!important}body{background:#fff}#stuRoot .s-card{border:0;padding:0}}
`;

export function mount(view, { db, user }) {
  if (!document.getElementById('stuStyle')) { const s = document.createElement('style'); s.id = 'stuStyle'; s.textContent = CSS; document.head.appendChild(s); }
  let lang = 'en'; try { const q = new URLSearchParams(location.search).get('lang'); const b = (navigator.language || 'en').slice(0, 2); const l = q || localStorage.getItem('bov-language') || (['ru', 'kk', 'uz', 'ky', 'tg', 'be', 'uk', 'hy', 'az'].includes(b) ? 'ru' : b); lang = L[l] ? l : 'en'; } catch {}
  let s = null, docs = [], preview = null, msg = '', editing = false;
  const t = () => L[lang];
  async function load() {
    const { data, error } = await db.from('bov_at_students').select('*').eq('user_id', user.id).maybeSingle();
    if (error) { view.innerHTML = `<div class="card"><p>Study in Austria is being set up. Please try again shortly.</p><p class="status">${esc(error.message)}</p></div>`; return; }
    s = data;
    if (s?.language && L[s.language]) lang = s.language;
    docs = s ? ((await db.from('bov_at_student_docs').select('*').eq('student_id', s.id).order('created_at')).data || []) : [];
    preview = s ? ((await db.rpc('bov_at_my_preview')).data || null) : null;
    render();
  }
  const opt = (list, cur, lab) => list.map(v => `<option value="${esc(v)}" ${String(cur ?? '') === String(v) ? 'selected' : ''}>${esc(lab ? lab(v) : v)}</option>`).join('');
  const inp = (id, label, val, type = 'text') => `<label for="${id}">${esc(label)}</label><input id="${id}" type="${type}" value="${esc(val ?? '')}">`;
  const bars = obj => { const e = Object.entries(obj || {}).sort((a, b) => b[1] - a[1]); const m = Math.max(1, ...e.map(x => x[1])); return e.map(([k, v]) => `<div class="bar"><span>${esc(t().fd[k] || k)}</span><s><i style="width:${(v / m * 100).toFixed(0)}%"></i></s><span>${v}</span></div>`).join(''); };
  function render() {
    const T = t(), st = s?.status || 'draft', locked = ['payment_pending', 'paid', 'released', 'closed'].includes(st);
    const pc = st === 'released' ? 'go' : ['payment_pending', 'paid'].includes(st) ? 'wait' : '';
    let h = `<div id="stuRoot"><div class="s-card"><div class="top"><div><h2 style="font-size:22px">${esc(T.title)}</h2><span class="pill ${pc}">${esc(T.st[st])}</span>${s ? ` <span class="status">${esc(s.reference)}</span>` : ''}</div>
      <div class="lang">${['en', 'ru', 'de'].map(l => `<button type="button" data-l="${l}" aria-pressed="${l === lang}">${l.toUpperCase()}</button>`).join('')}</div></div>${s ? '' : `<p class="lead" style="margin:10px 0 0">${esc(T.intro)}</p>`}</div>`;
    if (st === 'released' && s.report) h += report(T);
    else if (st === 'payment_pending') h += `<div class="s-card"><h2>${esc(T.pend_h)}</h2><p>${esc(T.pend_p)}</p></div>`;
    else if (st === 'paid') h += `<div class="s-card"><h2>${esc(T.st.paid)}</h2><p>${esc(T.paid_p)}</p></div>`;
    if (!['released'].includes(st) && s && !editing) {
      const g = s.grades || {};
      h += `<div class="s-card"><div class="top"><h2>${esc(T.sum)}</h2>${locked ? '' : `<button class="btn alt noprint" type="button" id="fEdit">${esc(T.edit)}</button>`}</div>
        <p style="font-size:14px;margin:6px 0">${esc([s.full_name, CN[s.certificate_country] || s.certificate_country, s.school_years ? s.school_years + ' ' + T.years.toLowerCase() : '', T.tl[s.target_level] || '', (s.target_fields || []).map(f => T.fd[f] || f).join(', ')].filter(Boolean).join(' · '))}</p>
        <p class="status" style="margin:0">${esc(T.de)}: ${esc(s.german_level === 'none' ? T.none : s.german_level)} · ${esc(T.en)}: ${esc(s.english_level === 'none' ? T.none : s.english_level)}${Number(s.uni_years) ? ' · ' + esc(T.uyears) + ': ' + esc(s.uni_years) : ''}</p>
        ${Object.keys(g).length ? `<p class="status" style="margin:6px 0 0">${SUBJECTS.filter(k => g[k]).map(k => esc(T.sub[k]) + ' ' + esc(g[k]) + '/' + esc(s.grade_scale || 5)).join(' · ')}</p>` : ''}</div>`;
    }
    if (!['released'].includes(st) && (!s || editing)) {
      h += `<div class="s-card"><h2>${esc(T.s1)}</h2><fieldset ${locked ? 'disabled' : ''} style="border:0;padding:0;margin:0">
        <h3>${esc(T.you)}</h3><div class="g2"><div>${inp('fName', T.full_name, s?.full_name)}</div><div>${inp('fPhone', T.phone, s?.phone)}</div><div>${inp('fNat', T.nationality, s?.nationality)}</div><div>${inp('fDob', T.dob, s?.date_of_birth, 'date')}</div></div>
        <h3>${esc(T.school)}</h3><div class="g3"><div><label for="fCc">${esc(T.cc)} *</label><select id="fCc"><option value="">—</option>${opt(COUNTRIES, s?.certificate_country, c => CN[c])}</select></div>
          <div><label for="fCt">${esc(T.ctype)}</label><select id="fCt"><option value="">—</option>${opt(Object.keys(T.ct), s?.certificate_type, k => T.ct[k])}</select></div>
          <div><label for="fYears">${esc(T.years)} *</label><select id="fYears"><option value="">—</option>${opt([10, 11, 12], s?.school_years)}</select></div>
          <div>${inp('fCyear', T.cyear, s?.certificate_year, 'number')}</div><div>${inp('fAvg', T.avg, s?.grade_average)}</div><div>${inp('fExam', T.nexam, s?.national_exam)}</div></div>
        <h3>${esc(T.gr)}</h3><p class="status" style="margin:0 0 6px">${esc(T.gr_p)}</p>
        <div class="g3"><div><label for="fScale">${esc(T.scale)}</label><select id="fScale">${opt([5, 10, 12, 100], s?.grade_scale || 5, v => T.sc[v])}</select></div>
        ${SUBJECTS.map(k => `<div><label for="g_${k}">${esc(T.sub[k])}</label><input id="g_${k}" class="fG" data-k="${k}" type="number" min="0" step="0.1" value="${esc((s?.grades || {})[k] ?? '')}"></div>`).join('')}</div>
        <h3>${esc(T.uni)}</h3><div class="g2"><div><label for="fUy">${esc(T.uyears)}</label><select id="fUy">${opt([0, 1, 2, 3, 4], s ? Math.min(4, Number(s.uni_years) || 0) : 0, v => v === 4 ? '4+' : String(v))}</select></div><div>${inp('fUf', T.ufield, s?.uni_field)}</div>
          <div><label for="fDl">${esc(T.dlevel)}</label><select id="fDl">${opt(Object.keys(T.dl), s?.degree_level || 'none', k => T.dl[k])}</select></div><div>${inp('fDf', T.dfield, s?.degree_field)}</div></div>
        <h3>${esc(T.langs)}</h3><div class="g3"><div><label for="fDe">${esc(T.de)}</label><select id="fDe">${opt(LEVELS, s?.german_level || 'none', v => v === 'none' ? T.none : v)}</select></div>
          <div><label for="fEn">${esc(T.en)}</label><select id="fEn">${opt(LEVELS, s?.english_level || 'none', v => v === 'none' ? T.none : v)}</select></div><div>${inp('fCerts', T.certs, s?.language_certificates)}</div></div>
        <label class="check"><input type="checkbox" id="fPrep" ${s?.prep_ok === false ? '' : 'checked'}> ${esc(T.prep)}</label>
        <h3>${esc(T.want)}</h3><div class="g3"><div><label for="fTl">${esc(T.tlevel)} *</label><select id="fTl"><option value="">—</option>${opt(Object.keys(T.tl), s?.target_level, k => T.tl[k])}</select></div><div>${inp('fStart', T.start, s?.start_semester)}</div><div>${inp('fInt', T.interests, s?.interests)}</div></div>
        <label>${esc(T.tfields)}</label><div class="chips">${FIELDS.map(f => `<label><input type="checkbox" class="fF" value="${esc(f)}" ${(s?.target_fields || []).includes(f) ? 'checked' : ''}> ${esc(T.fd[f])}</label>`).join('')}</div>
        <label>${esc(T.cities)}</label><div class="chips">${CITIES.map(c => `<label><input type="checkbox" class="fC" value="${esc(c)}" ${(s?.preferred_cities || []).includes(c) ? 'checked' : ''}> ${esc(c)}</label>`).join('')}</div>
        <label for="fNotes">${esc(T.notes)}</label><textarea id="fNotes" rows="2">${esc(s?.notes || '')}</textarea>
        ${locked ? '' : `<div class="navrow noprint"><span class="status" id="fMsg">${esc(msg)}</span><button class="btn" type="button" id="fSave">${esc(T.save)}</button></div>`}</fieldset></div>`;
    }
    if (!['released'].includes(st) && s && !editing) {
      {
        h += `<div class="s-card"><h2>${esc(T.s2)}</h2><p class="status">${esc(T.ftypes)}</p>${DOCS.map(k => { const have = docs.filter(d => d.kind === k); return `<div class="doc"><div><b>${esc(T.dk[k])}</b>${k === 'certificate' || (k === 'transcript' && s.target_level === 'bachelor') || (k === 'degree' && s.target_level !== 'bachelor') ? ` <span class="pill wait">${esc(T.req_doc)}</span>` : ''}${have.map(d => `<br><small>${esc(d.file_name)} ${locked ? '' : `· <a href="#" data-del="${d.id}">${esc(T.del)}</a>`}</small>`).join('')}</div>${locked ? '' : `<label class="btn alt noprint" style="margin:0;cursor:pointer"><span>${esc(T.up)}</span><input type="file" hidden data-kind="${k}" accept="application/pdf,image/*,.doc,.docx"></label>`}</div>`; }).join('')}</div>`;
        h += `<div class="s-card"><h2>${esc(T.s3)}</h2>${preview && preview.total ? `<div class="top"><div><span class="big">${preview.total}</span> <span>${esc(T.pv_total)}</span></div></div>${(s.preferred_cities || []).length ? `<p class="status" style="margin:6px 0 0">${esc(T.cities_first)}</p>` : ''}
          <div class="kp"><div><b>${preview.institutions}</b><span>${esc(T.pv_inst)}</span></div><div><b>${preview.strong}</b><span>${esc(T.t_strong)}</span></div><div><b>${preview.conditional}</b><span>${esc(T.t_cond)}</span></div><div><b>${preview.unlikely}</b><span>${esc(T.t_unl)}</span></div></div>
          ${preview.not_possible ? `<p class="status">+ ${preview.not_possible} ${esc(T.t_np)}</p>` : ''}
          <div class="g2"><div><h3>${esc(T.pv_field)}</h3>${bars(preview.by_field)}</div><div><h3>${esc(T.pv_city)}</h3>${bars(preview.by_city)}</div></div>` : `<p class="status">${esc(preview && preview.needs ? T.needs[preview.needs] : (preview && preview.total === 0 ? '0 ' + T.pv_total : T.pv_none))}</p>`}</div>`;
        if (!locked && preview && preview.total) {
          const ok = docs.some(d => d.kind === 'certificate' || d.kind === 'degree');
          h += `<div class="buy noprint"><div><h2>${esc(T.buy_h)}</h2><p style="margin:0;opacity:.9">${esc(T.buy_p)}</p></div><div><button class="btn" type="button" id="fBuy" ${ok ? '' : 'disabled'}>${esc(T.buy)}</button>${ok ? '' : `<p style="margin:6px 0 0;font-size:13px;opacity:.85">${esc(T.buy_need)}</p>`}</div></div>`;
        }
      }
    }
    view.innerHTML = h + '</div>';
    wire();
  }
  function report(T) {
    const r = s.report || {}, ps = r.programmes || [];
    const groups = ['strong', 'conditional', 'unlikely'].map(k => [k, ps.filter(p => p.tier === k)]).filter(g => g[1].length);
    return `<div class="s-card"><div class="top"><h2>${esc(T.s4)}</h2><button class="btn alt noprint" type="button" onclick="window.print()">${esc(T.r_print)}</button></div>
      <p class="status">${esc(T.r_gen)} ${esc(new Date(r.generated_at || s.released_at).toLocaleDateString())} · ${esc(s.reference)}</p>
      ${r.note ? `<div class="okbox" style="margin:10px 0"><b>${esc(T.r_note)}:</b> ${esc(r.note)}</div>` : ''}
      ${r.country_rule ? `<h3>${esc(T.r_rule)} · ${esc(r.country_rule.country)}</h3><p style="font-size:14px">${esc(r.country_rule.certificate || '')}${r.country_rule.national_exam ? ' · ' + esc(r.country_rule.national_exam) : ''}<br>${esc(r.country_rule.summary || '')}${r.country_rule.legalisation ? '<br>Legalisation: ' + esc(r.country_rule.legalisation) : ''}</p>` : ''}
      <h3>${esc(T.r_check)}</h3><ul style="font-size:14px">${T.check.map(c => `<li>${esc(c)}</li>`).join('')}</ul>
      <h3>${esc(T.r_progs)} (${ps.length})</h3>
      ${groups.map(([k, list]) => `<h3 style="color:#1b5e33">${esc(T.tier[k])} · ${list.length}</h3>${list.map(p => `<div class="prog"><b>${esc(p.title)}</b><br><span class="status">${esc([p.institution, p.location, (p.languages || []).join(', '), p.degree].filter(Boolean).join(' · '))}</span>
        ${(p.notes || []).length ? `<ul>${p.notes.map(n => `<li>${esc(n)}</li>`).join('')}</ul>` : ''}
        <div style="margin-top:6px;font-size:14px">${p.apply_url ? `<a href="${esc(p.apply_url)}" target="_blank" rel="noopener">${esc(T.r_apply)} ↗</a>` : ''}${p.curriculum_url ? ` &nbsp;·&nbsp; <a href="${esc(p.curriculum_url)}" target="_blank" rel="noopener">${esc(T.r_curr)} ↗</a>` : ''}<span class="noprint">${p.apply_url ? `<br><small style="color:#607288">${esc(p.apply_url)}</small>` : ''}</span></div></div>`).join('')}`).join('')}
      <p class="status" style="margin-top:14px">${esc(T.disc)}</p></div>`;
  }
  function wire() {
    const $ = id => view.querySelector('#' + id);
    view.querySelectorAll('[data-l]').forEach(b => b.onclick = async () => { lang = b.dataset.l; try { localStorage.setItem('bov-language', lang); } catch {} if (s && !['paid', 'released', 'closed'].includes(s.status)) await db.from('bov_at_students').update({ language: lang }).eq('id', s.id); render(); });
    if ($('fEdit')) $('fEdit').onclick = () => { editing = true; render(); };
    if ($('fSave')) $('fSave').onclick = async () => {
      const v = id => $(id).value.trim();
      const row = { user_id: user.id, email: user.email, language: lang, full_name: v('fName') || null, phone: v('fPhone') || null, nationality: v('fNat') || null, date_of_birth: v('fDob') || null,
        certificate_country: v('fCc') || null, certificate_type: v('fCt') || null, school_years: v('fYears') ? parseInt(v('fYears'), 10) : null, certificate_year: v('fCyear') ? parseInt(v('fCyear'), 10) : null,
        grade_average: v('fAvg') || null, national_exam: v('fExam') || null, uni_years: parseInt(v('fUy'), 10) || 0, uni_field: v('fUf') || null, degree_level: v('fDl'), degree_field: v('fDf') || null,
        german_level: v('fDe'), english_level: v('fEn'), language_certificates: v('fCerts') || null, prep_ok: $('fPrep').checked, target_level: v('fTl') || null,
        target_fields: [...view.querySelectorAll('.fF:checked')].map(c => c.value), preferred_cities: [...view.querySelectorAll('.fC:checked')].map(c => c.value),
        start_semester: v('fStart') || null, interests: v('fInt') || null, notes: v('fNotes') || null };
      row.grade_scale = parseInt(v('fScale'), 10) || 5;
      row.grades = {}; view.querySelectorAll('.fG').forEach(i => { const n = parseFloat(i.value); if (n > 0) row.grades[i.dataset.k] = n; });
      if (!row.certificate_country || !row.school_years || !row.target_level) { $('fMsg').textContent = t().req; return; }
      if (row.target_level === 'bachelor' && Object.keys(row.grades).length < 3) { $('fMsg').textContent = t().grades_req; return; }
      row.status = 'submitted';
      $('fSave').disabled = true;
      const r = s ? await db.from('bov_at_students').update(row).eq('id', s.id) : await db.from('bov_at_students').insert(row);
      if (r.error) { $('fMsg').textContent = r.error.message; $('fSave').disabled = false; return; }
      msg = t().saved; editing = false; await load(); msg = '';
    };
    view.querySelectorAll('input[data-kind]').forEach(inp => inp.onchange = async () => {
      const f = inp.files[0]; if (!f) return; if (f.size > 10 * 1024 * 1024) { alert('Max 10 MB'); return; }
      const sp = inp.closest('label').querySelector('span'); sp.textContent = t().upd;
      const ext = (f.name.split('.').pop() || 'bin').toLowerCase().replace(/[^a-z0-9]/g, '').slice(0, 5);
      const path = `${user.id}/${inp.dataset.kind}-${Date.now()}.${ext}`;
      const up = await db.storage.from(BUCKET).upload(path, f, { contentType: f.type || undefined });
      if (up.error) { alert(up.error.message); sp.textContent = t().up; return; }
      const ins = await db.from('bov_at_student_docs').insert({ student_id: s.id, user_id: user.id, kind: inp.dataset.kind, file_name: f.name.slice(0, 160), storage_path: path });
      if (ins.error) { alert(ins.error.message); }
      await load();
    });
    view.querySelectorAll('[data-del]').forEach(a => a.onclick = async e => {
      e.preventDefault(); const d = docs.find(x => x.id === a.dataset.del); if (!d) return;
      await db.storage.from(BUCKET).remove([d.storage_path]); await db.from('bov_at_student_docs').delete().eq('id', d.id); await load();
    });
    if ($('fBuy')) $('fBuy').onclick = async () => {
      $('fBuy').disabled = true;
      try { const { data: { session } } = await db.auth.getSession(); const r = await fetch(FN, { method: 'POST', headers: { Authorization: 'Bearer ' + session.access_token, 'Content-Type': 'application/json' }, body: JSON.stringify({ mode: 'request_report' }) }); const j = await r.json().catch(() => ({})); if (!r.ok || j.ok === false) throw Error(j.error || 'Error ' + r.status); }
      catch (e) { alert(e.message); $('fBuy').disabled = false; return; }
      await load(); view.scrollIntoView({ behavior: 'smooth' });
    };
  }
  load();
}
