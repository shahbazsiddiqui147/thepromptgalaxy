import { NextResponse } from 'next/server'
import { savedPromptIds, toggleSaved } from '@/lib/accounts'
import { getCurrentCustomer } from '@/lib/customerAuth'

// Small endpoint for the client-side "personalized island" pattern: the prompt
// page is rendered without knowing the visitor, and a client component asks
// here after loading whether they are signed in and what they have saved.
//
// This static path is resolved ahead of Payload's catch-all /api/[...slug].

export async function GET() {
  const customer = await getCurrentCustomer()

  if (!customer) {
    return NextResponse.json({ loggedIn: false })
  }

  return NextResponse.json({
    loggedIn: true,
    savedPromptIds: await savedPromptIds(customer.id),
  })
}

export async function POST(request: Request) {
  const customer = await getCurrentCustomer()
  if (!customer) {
    return NextResponse.json({ error: 'unauthenticated' }, { status: 401 })
  }

  let body: unknown
  try {
    body = await request.json()
  } catch {
    return NextResponse.json({ error: 'invalid_body' }, { status: 400 })
  }

  const promptId = (body as { promptId?: unknown } | null)?.promptId
  if (typeof promptId !== 'number' || !Number.isInteger(promptId) || promptId <= 0) {
    return NextResponse.json({ error: 'invalid_prompt_id' }, { status: 400 })
  }

  const result = await toggleSaved(customer.id, promptId)
  if (result === 'not_found') {
    return NextResponse.json({ error: 'prompt_not_found' }, { status: 404 })
  }

  return NextResponse.json({ saved: result === 'saved' })
}
