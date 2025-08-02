import OpenAI from 'openai';

export class OpenAIClient {
  private client: OpenAI;
  
  constructor(apiKey: string) {
    this.client = new OpenAI({
      apiKey,
      dangerouslyAllowBrowser: true // Note: In production, use a backend proxy
    });
  }
  
  async getChatCompletion(
    message: string, 
    conversationHistory: Array<{role: string; content: string}> = []
  ): Promise<{ response: string; usage?: any }> {
    try {
      const messages = [
        {
          role: 'system' as const,
          content: 'You are a helpful AI assistant. Keep your responses concise and conversational, suitable for voice interaction. Aim for responses under 100 words unless specifically asked for detailed information.'
        },
        ...conversationHistory,
        {
          role: 'user' as const,
          content: message
        }
      ];
      
      const completion = await this.client.chat.completions.create({
        model: 'gpt-3.5-turbo',
        messages,
        max_tokens: 150,
        temperature: 0.7,
        stream: false
      });
      
      const response = completion.choices[0]?.message?.content || 'I apologize, but I couldn\'t generate a response.';
      
      return {
        response,
        usage: completion.usage
      };
    } catch (error) {
      console.error('OpenAI API error:', error);
      throw new Error(`Failed to get AI response: ${error}`);
    }
  }
}