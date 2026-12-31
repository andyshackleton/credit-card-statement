// This public build-time flag is scoped to the protected preview branch.
export const previewSender = process.env.NEXT_PUBLIC_SC_PREVIEW_SENDER === 'hello@yotion.co.uk';
export const senderAddress = previewSender ? 'hello@yotion.co.uk' : 'hello@creditcardstatement.co.uk';
