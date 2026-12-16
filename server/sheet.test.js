import { test } from 'node:test'
import assert from 'node:assert/strict'
import { mkdtempSync, writeFileSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import { execFileSync } from 'node:child_process'
import { readSheet } from 'read-excel-file/node'
import { parseDelimited, rowsToPeople, templateCsv } from '../src/sheet.js'

test('the csv template maps icons, emails, and the example person', () => {
  const { people, errors } = rowsToPeople(parseDelimited(templateCsv()))
  assert.deepEqual(errors, [])
  assert.equal(people.length, 1)
  const person = people[0]
  assert.equal(person.example, true)
  assert.equal(person.name, 'Example Person')
  assert.equal(person.role, 'Designer')
  assert.equal(person.location, 'Brooklyn')
  assert.equal(person.linkTitle, 'Portfolio')
  assert.equal(person.link, 'https://example.com')
  assert.equal(person.email, 'hello@example.com')
  assert.equal(person.work, '(718) 555-0100')
  assert.equal(person.mobile, '(917) 555-0199')
  assert.deepEqual(person.socials, [
    { icon: 'Instagram', url: 'https://instagram.com/example' },
    { icon: 'Linkedin', url: 'https://linkedin.com/in/example' },
    { icon: 'Mail', url: 'mailto:hello@example.com' },
  ])
})

test('spreadsheet rows accept named columns, quotes, and semicolons', () => {
  const csv = ['Name,Role,Instagram,Email,Website', '"Chen, Mia",Designer,instagram.com/mia,mia@example.com,mia.example'].join('\n')
  const { people, errors } = rowsToPeople(parseDelimited(csv))
  assert.deepEqual(errors, [])
  assert.equal(people[0].name, 'Chen, Mia')
  assert.equal(people[0].socials[0].icon, 'Instagram')
  assert.equal(people[0].socials[0].url, 'https://instagram.com/mia')
  assert.equal(people[0].email, 'mia@example.com')
  assert.equal(people[0].socials.length, 1)
  assert.equal(people[0].link, 'https://mia.example')

  const phones = 'Name,Work phone,Mobile phone\nAda West,+1 (202) 555-0100,202.555.0199\nBen Ortiz,call me,123'
  const dialed = rowsToPeople(parseDelimited(phones))
  assert.equal(dialed.people.length, 1)
  assert.equal(dialed.people[0].work, '+1 (202) 555-0100')
  assert.equal(dialed.people[0].mobile, '202.555.0199')
  assert.match(dialed.errors[0].message, /work phone/)
  assert.match(dialed.errors[0].message, /mobile phone/)

  const semi = 'Name;Role;Photo\nAda West;Editor;https://images.example/ada.jpg\n\n;missing name;'
  const parsed = rowsToPeople(parseDelimited(semi))
  assert.equal(parsed.people.length, 1)
  assert.equal(parsed.people[0].photo, 'https://images.example/ada.jpg')
  assert.match(parsed.errors[0].message, /name/)
})

test('a sheet without a name column is rejected', () => {
  const { people, errors } = rowsToPeople([['Role', 'City'], ['Designer', 'Austin']])
  assert.deepEqual(people, [])
  assert.match(errors[0].message, /Name column/)
})

test('an excel workbook uses the same columns', async () => {
  const dir = mkdtempSync(join(tmpdir(), 'bloom-sheet-'))
  const path = join(dir, 'people.xlsx')
  execFileSync('python3', [
    '-c',
    `
import zipfile
files = {
"[Content_Types].xml": """<?xml version="1.0" encoding="UTF-8" standalone="yes"?>
<Types xmlns="http://schemas.openxmlformats.org/package/2006/content-types">
<Default Extension="rels" ContentType="application/vnd.openxmlformats-package.relationships+xml"/>
<Default Extension="xml" ContentType="application/xml"/>
<Override PartName="/xl/workbook.xml" ContentType="application/vnd.openxmlformats-officedocument.spreadsheetml.sheet.main+xml"/>
<Override PartName="/xl/worksheets/sheet1.xml" ContentType="application/vnd.openxmlformats-officedocument.spreadsheetml.worksheet+xml"/>
</Types>""",
"_rels/.rels": """<?xml version="1.0" encoding="UTF-8" standalone="yes"?>
<Relationships xmlns="http://schemas.openxmlformats.org/package/2006/relationships">
<Relationship Id="rId1" Type="http://schemas.openxmlformats.org/officeDocument/2006/relationships/officeDocument" Target="xl/workbook.xml"/>
</Relationships>""",
"xl/workbook.xml": """<?xml version="1.0" encoding="UTF-8" standalone="yes"?>
<workbook xmlns="http://schemas.openxmlformats.org/spreadsheetml/2006/main" xmlns:r="http://schemas.openxmlformats.org/officeDocument/2006/relationships">
<sheets><sheet name="People" sheetId="1" r:id="rId1"/></sheets>
</workbook>""",
"xl/_rels/workbook.xml.rels": """<?xml version="1.0" encoding="UTF-8" standalone="yes"?>
<Relationships xmlns="http://schemas.openxmlformats.org/package/2006/relationships">
<Relationship Id="rId1" Type="http://schemas.openxmlformats.org/officeDocument/2006/relationships/worksheet" Target="worksheets/sheet1.xml"/>
</Relationships>""",
"xl/worksheets/sheet1.xml": """<?xml version="1.0" encoding="UTF-8" standalone="yes"?>
<worksheet xmlns="http://schemas.openxmlformats.org/spreadsheetml/2006/main">
<sheetData>
<row r="1">
<c r="A1" t="inlineStr"><is><t>Name</t></is></c>
<c r="B1" t="inlineStr"><is><t>Role</t></is></c>
<c r="C1" t="inlineStr"><is><t>Instagram</t></is></c>
</row>
<row r="2">
<c r="A2" t="inlineStr"><is><t>Mia Chen</t></is></c>
<c r="B2" t="inlineStr"><is><t>Designer</t></is></c>
<c r="C2" t="inlineStr"><is><t>https://instagram.com/mia</t></is></c>
</row>
</sheetData>
</worksheet>""",
}
with zipfile.ZipFile(${JSON.stringify(path)}, "w") as book:
    for name, content in files.items():
        book.writestr(name, content)
`,
  ])
  const rows = await readSheet(path)
  const { people, errors } = rowsToPeople(rows)
  assert.deepEqual(errors, [])
  assert.equal(people[0].name, 'Mia Chen')
  assert.equal(people[0].role, 'Designer')
  assert.equal(people[0].socials[0].url, 'https://instagram.com/mia')
})
