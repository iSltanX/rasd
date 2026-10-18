/**
 * إدارة المشاريع (§10.2) — منطق بلا JSX، منفصل عن `ProjectsPanel.tsx` عمدًا،
 * نفس نمط `context.ts` المجاور.
 *
 * **حذف مشروع لا يحذف محتواه أبدًا — ينقله**: خمسة مخازن تشير إليه
 * بـ`projectId` (`captures` و`colors` و`palettes` و`references` و`guides`)،
 * وحذفٌ تتاليًّا (cascade) كان يعني أن ضغطة واحدة تمحو مئات اللقطات بلا
 * تراجع مقصود لهذا الفعل بعينه — تراجعٌ من هذا الحجم يحتاج تأكيدًا صريحًا
 * لا حذفًا صامتًا. فالمشروع نفسه يزول، ومحتواه يُعاد تعيينه إلى مشروع آخر
 * يختاره المستخدم أو إلى «بلا مشروع» (`null`).
 */

import { errText, ok, type Result } from '@/shared/result'
import {
  captures,
  colors,
  deleteProjectWithReassign,
  guides,
  palettes,
  projects,
  references,
  updateProject,
} from '@/shared/storage/repository'

import type { ProjectRecord } from '@/shared/storage/schema'

/**
 * المشاريع بترتيب إنشائها — كما ترتّبها النظرة العامّة (`project-overview.ts`).
 *
 * `getAll` يُرجعها بترتيب مفتاحها، والمفتاح `randomUUID`: ترتيبٌ عشوائي يختلف بين اللوحة والنظرة
 * والشريط، فيقع المشروع الجديد في أيّ موضع (`STAGES/04`، لقطة `projects / created`).
 */
export async function loadProjects(): Promise<Result<ProjectRecord[]>> {
  const list = await projects.getAll()
  return list.ok ? ok([...list.value].sort((a, b) => a.createdAt - b.createdAt)) : list
}

export async function createProject(
  name: string,
  color: string,
  now = Date.now(),
): Promise<Result<ProjectRecord>> {
  const record: ProjectRecord = {
    id: crypto.randomUUID(),
    name,
    color,
    createdAt: now,
    updatedAt: now,
  }
  const written = await projects.put(record)
  if (!written.ok) return written
  return ok(record)
}

export async function renameProject(
  id: string,
  name: string,
  now = Date.now(),
): Promise<Result<null>> {
  const written = await updateProject(id, (found) => ({ ...found, name, updatedAt: now }))
  if (!written.ok) return written
  return ok(null)
}

export async function setProjectColor(
  id: string,
  color: string,
  now = Date.now(),
): Promise<Result<null>> {
  const written = await updateProject(id, (found) => ({ ...found, color, updatedAt: now }))
  if (!written.ok) return written
  return ok(null)
}

/** ينقل لقطات مُحدَّدة إلى مشروع (أو إلى «بلا مشروع» بتمرير `null`) — «نقل عناصر» في §10.2. */
export async function moveCapturesToProject(
  ids: readonly string[],
  projectId: string | null,
): Promise<Result<number>> {
  let moved = 0
  for (const id of ids) {
    const found = await captures.get(id)
    if (!found.ok) continue
    const written = await captures.put({ ...found.value, projectId })
    if (written.ok) moved += 1
  }
  return ok(moved)
}

/**
 * ينقل لوحات/ألوان/مراجع/أدلة مُحدَّدة إلى مشروع — نفس نمط
 * `moveCapturesToProject` أعلاه حرفيًّا، أربع مرّات لأربعة أنواع. سدّ فجوة
 * التسليم المسجَّلة في ملفّ المرحلة 18 السابق (تاريخ Git) §4/§8`: الحقل `projectId` مبنيّ منذ
 * المرحلة 3 على الأنواع الأربعة (`schema.ts`)، ولم تكن واجهة تكتبه قبل
 * هذه الدفعة.
 */
export async function moveColorsToProject(
  ids: readonly string[],
  projectId: string | null,
): Promise<Result<number>> {
  let moved = 0
  for (const id of ids) {
    const found = await colors.get(id)
    if (!found.ok) continue
    const written = await colors.put({ ...found.value, projectId })
    if (written.ok) moved += 1
  }
  return ok(moved)
}

export async function movePalettesToProject(
  ids: readonly string[],
  projectId: string | null,
): Promise<Result<number>> {
  let moved = 0
  for (const id of ids) {
    const found = await palettes.get(id)
    if (!found.ok) continue
    const written = await palettes.put({ ...found.value, projectId })
    if (written.ok) moved += 1
  }
  return ok(moved)
}

export async function moveReferencesToProject(
  ids: readonly string[],
  projectId: string | null,
): Promise<Result<number>> {
  let moved = 0
  for (const id of ids) {
    const found = await references.get(id)
    if (!found.ok) continue
    const written = await references.put({ ...found.value, projectId })
    if (written.ok) moved += 1
  }
  return ok(moved)
}

export async function moveGuidesToProject(
  ids: readonly string[],
  projectId: string | null,
): Promise<Result<number>> {
  let moved = 0
  for (const id of ids) {
    const found = await guides.get(id)
    if (!found.ok) continue
    const written = await guides.put({ ...found.value, projectId })
    if (written.ok) moved += 1
  }
  return ok(moved)
}

/**
 * يحذف مشروعًا وينقل محتواه أوّلًا في معاملة ذرّية واحدة (`deleteProjectWithReassign`).
 *
 * `toProjectId === id` (نقل مشروع إلى نفسه) يُرفَض صراحةً — لا تناقض صامت.
 */
export async function deleteProject(
  id: string,
  moveContentTo: string | null,
): Promise<Result<null>> {
  if (moveContentTo === id) {
    return errText('invalid-data', 'لا يمكن نقل محتوى مشروع إلى نفسه.')
  }

  return deleteProjectWithReassign(id, moveContentTo)
}
