declare module 'mammoth' {
  interface MammothResult {
    value: string;
    messages: Array<{ type: string; message: string }>;
  }

  interface MammothModule {
    extractRawText(input: { arrayBuffer: ArrayBuffer }): Promise<MammothResult>;
    convertToHtml(input: { arrayBuffer: ArrayBuffer }): Promise<MammothResult>;
  }

  const mammoth: MammothModule;
  export default mammoth;
  export const extractRawText: MammothModule['extractRawText'];
  export const convertToHtml: MammothModule['convertToHtml'];
}
