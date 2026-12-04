// The call to Claude, in its own module so the SDK is only downloaded once a key is entered.
import Anthropic from '@anthropic-ai/sdk';

/** Claude's recap of `input`; throws an Error with a message fit to show the reader. */
export async function requestRecap(apiKey: string, model: string, input: string, system: string): Promise<string> {
  const client = new Anthropic({ apiKey, dangerouslyAllowBrowser: true });
  try {
    const res = await client.messages.create({
      model,
      max_tokens: 16000,
      output_config: { effort: 'low' },
      system,
      messages: [{ role: 'user', content: input }],
    });
    if (res.stop_reason === 'refusal') throw new Error('Claude declined to write this recap.');
    const text = res.content.flatMap((b) => (b.type === 'text' ? [b.text] : [])).join('').trim();
    if (!text) throw new Error('Claude sent back an empty recap.');
    return text;
  } catch (e) {
    if (e instanceof Anthropic.AuthenticationError) throw new Error('The API key wasn’t accepted. Check it in the Saves tab.');
    if (e instanceof Anthropic.PermissionDeniedError) throw new Error('This API key isn’t allowed to use that model.');
    if (e instanceof Anthropic.RateLimitError) throw new Error('Too many requests to Claude right now. Try again in a minute.');
    if (e instanceof Anthropic.APIConnectionError) throw new Error('Couldn’t reach Claude. Are you offline?');
    if (e instanceof Anthropic.APIError) throw new Error(`Claude couldn’t write the recap (error ${e.status ?? '?'}).`);
    throw e;
  }
}
