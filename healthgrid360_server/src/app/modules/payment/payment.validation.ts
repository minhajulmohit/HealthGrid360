import { z } from "zod";

export const initiatePaymentValidation = z.object({
  body: z.object({
    appointmentId: z.string().trim().min(1).max(128),
  }).strict(),
  params: z.object({}).optional(),
  query: z.object({}).optional(),
});

const providerInitiateBody = z.object({
  appointmentId: z.string().trim().min(1).max(128),
  currency: z.enum(["USD", "BDT"]),
}).strict();

export const initiateStripePaymentValidation = z.object({
  body: providerInitiateBody.extend({ currency: z.literal("USD") }),
  params: z.object({}).optional(),
  query: z.object({}).optional(),
});

export const initiateSslCommerzPaymentValidation = z.object({
  body: providerInitiateBody.extend({ currency: z.literal("BDT") }),
  params: z.object({}).optional(),
  query: z.object({}).optional(),
});

const callbackBody = z.object({
  tran_id: z.string().trim().optional(),
  val_id: z.string().trim().optional(),
  session_id: z.string().trim().optional(),
  payment_intent: z.string().trim().optional(),
  status: z.string().trim().optional(),
  amount: z.union([z.string(), z.number()]).optional(),
  currency: z.string().trim().optional(),
}).passthrough();

export const paymentCallbackValidation = z.object({
  body: callbackBody,
  params: z.object({}).optional(),
  query: z.object({}).optional(),
});

export const paymentRedirectValidation = z.object({
  query: z.object({
    session_id: z.string().trim().min(1).max(256),
  }),
});

export const verifyStripeValidation = z.object({
  query: z.object({
    session_id: z.string().trim().min(1, "session_id is required.").max(256),
  }),
});

export const verifyPaymentReturnValidation = z.object({
  query: z.object({
    session_id: z.string().trim().min(1).max(256).optional(),
    tran_id: z.string().trim().min(1).max(256).optional(),
    transaction_id: z.string().trim().min(1).max(256).optional(),
  }).refine(
    (query) => Boolean(query.session_id || query.tran_id || query.transaction_id),
    "A session_id or transaction id is required.",
  ),
});
