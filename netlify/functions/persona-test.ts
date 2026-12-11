import OpenAI from 'openai'

export default async function handler(): Promise<Response> {
  try {
    const openai = new OpenAI()
    const completion = await openai.chat.completions.create({
      model: 'gpt-5.4-mini',
      messages: [
        {
          role: 'system',
          content:
            'You create witty, warm, one-line job hunt personas for a year-in-review app.',
        },
        {
          role: 'user',
          content:
            'Give me one short, punchy one-line job hunt persona for a resilient job seeker in 2026.',
        },
      ],
    })

    const persona = completion.choices[0]?.message?.content?.trim() ?? ''
    return Response.json({ persona }, { status: 200 })
  } catch (err) {
    const message =
      err instanceof Error ? err.message : 'Failed to generate persona'
    return Response.json({ error: message }, { status: 500 })
  }
}
