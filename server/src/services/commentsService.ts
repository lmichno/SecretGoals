import type { Prisma } from '../generated/prisma/client.js'
import { COMMENTS_PAGE, parsePageQuery } from '../domain/feedRules.js'
import prisma from '../prisma.js'
import { parseCommentInput } from '../utils/commentValidation.js'
import { HttpError } from '../utils/httpError.js'
import { findVisiblePost } from './feedService.js'

/** Komentarz pod wpisem. Bez e-maila i id autora (ADR-007). */
export interface CommentDto {
  id: string
  content: string
  createdAt: Date
  author: { alias: string }
  isMine: boolean
  /** Usunąć może autor komentarza albo autor wpisu (ADR-023) */
  canDelete: boolean
}

const commentSelect = {
  id: true,
  content: true,
  createdAt: true,
  authorId: true,
  author: { select: { alias: true } },
} satisfies Prisma.CommentSelect

type CommentRow = Prisma.CommentGetPayload<{ select: typeof commentSelect }>

function toDto(row: CommentRow, userId: string, postAuthorId: string): CommentDto {
  return {
    id: row.id,
    content: row.content,
    createdAt: row.createdAt,
    author: { alias: row.author.alias },
    isMine: row.authorId === userId,
    canDelete: row.authorId === userId || postAuthorId === userId,
  }
}

/** GET /api/posts/:id/comments: od najstarszych, stronicowane kursorem (ADR-006) */
export async function listComments(
  userId: string,
  postId: string,
  query: Record<string, unknown>
): Promise<{ items: CommentDto[]; nextCursor: string | null }> {
  const post = await findVisiblePost(postId)
  const { limit, cursor } = parsePageQuery(query, COMMENTS_PAGE)

  if (cursor) {
    const exists = await prisma.comment.count({ where: { id: cursor, postId } })
    if (exists === 0) throw new HttpError(400, 'Nieprawidłowy kursor')
  }

  const rows = await prisma.comment.findMany({
    where: { postId },
    orderBy: [{ createdAt: 'asc' }, { id: 'asc' }],
    take: limit + 1,
    ...(cursor ? { cursor: { id: cursor }, skip: 1 } : {}),
    select: commentSelect,
  })
  const page = rows.slice(0, limit)
  return {
    items: page.map((row) => toDto(row, userId, post.authorId)),
    nextCursor: rows.length > limit ? (page.at(-1)?.id ?? null) : null,
  }
}

/** POST /api/posts/:id/comments (US04, scenariusz 1 i 2) */
export async function addComment(
  userId: string,
  postId: string,
  body: unknown
): Promise<CommentDto> {
  const post = await findVisiblePost(postId)
  const content = parseCommentInput(body)
  const row = await prisma.comment.create({
    data: { postId, authorId: userId, content },
    select: commentSelect,
  })
  return toDto(row, userId, post.authorId)
}

/** DELETE /api/posts/:id/comments/:commentId: autor komentarza albo autor wpisu */
export async function deleteComment(
  userId: string,
  postId: string,
  commentId: string
): Promise<void> {
  const post = await findVisiblePost(postId)
  const comment = await prisma.comment.findFirst({
    where: { id: commentId, postId },
    select: { authorId: true },
  })
  if (!comment) throw new HttpError(404, 'Nie znaleziono komentarza')
  if (comment.authorId !== userId && post.authorId !== userId) {
    throw new HttpError(403, 'Możesz usuwać tylko swoje komentarze i komentarze pod swoim wpisem')
  }
  // deleteMany: równoległe usunięcie tego samego komentarza nie kończy się błędem 500
  await prisma.comment.deleteMany({ where: { id: commentId } })
}
