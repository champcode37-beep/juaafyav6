// @ts-ignore
import { serve } from "https://deno.land/std@0.168.0/http/server.ts"
// @ts-ignore
import { authenticateRequest } from '../_shared/auth.ts'
// @ts-ignore
import { getCorsHeaders, handleCorsPreFlight } from '../_shared/cors.ts'
// @ts-ignore
import { getTimestamp, buildStkPassword } from '../_shared/mpesa.ts'

const DEFAULT_BASE_URL = "https://sandbox.safaricom.co.ke"

// @ts-ignore
serve(async (req: Request) => {
  const corsPreFlight = handleCorsPreFlight(req)
  if (corsPreFlight) return corsPreFlight

  const origin = req.headers.get('origin')
  const corsHeaders = getCorsHeaders(origin)

  try {
    const { user, error: authError, status: authStatus } = await authenticateRequest(req)
    if (authError) {
      return new Response(JSON.stringify({ status: false, message: authError }), { status: authStatus, headers: corsHeaders })
    }

    if (req.method !== 'POST') {
      return new Response(JSON.stringify({ status: false, message: 'Method not allowed' }), { status: 405, headers: corsHeaders })
    }

    const { action, amount, phone, accountReference, description, checkoutRequestId } = await req.json()
    if (!action) throw new Error('Missing action')

    // @ts-ignore
    const consumerKey = Deno.env.get('MPESA_CONSUMER_KEY') || ''
    // @ts-ignore
    const consumerSecret = Deno.env.get('MPESA_CONSUMER_SECRET') || ''
    // @ts-ignore
    const shortcode = Deno.env.get('MPESA_SHORTCODE') || ''
    // @ts-ignore
    const passkey = Deno.env.get('MPESA_PASSKEY') || ''
    // @ts-ignore
    const callbackUrl = Deno.env.get('MPESA_CALLBACK_URL') || ''

    if (!consumerKey || !consumerSecret || !shortcode || !passkey || !callbackUrl) {
      throw new Error('M-Pesa Daraja configuration missing')
    }

    // @ts-ignore
    const baseUrl = Deno.env.get('MPESA_BASE_URL') || DEFAULT_BASE_URL
    const token = await getAccessToken(baseUrl, consumerKey, consumerSecret)

    if (action === 'stk_push') {
      if (!amount || amount <= 0) throw new Error('Invalid amount')
      if (!phone) throw new Error('Missing phone')
      if (!accountReference) throw new Error('Missing account reference')

      const timestamp = getTimestamp()
      const password = buildStkPassword(shortcode, passkey, timestamp)

      const payload = {
        BusinessShortCode: shortcode,
        Password: password,
        Timestamp: timestamp,
        TransactionType: "CustomerPayBillOnline",
        Amount: Math.round(amount),
        PartyA: phone,
        PartyB: shortcode,
        PhoneNumber: phone,
        CallBackURL: callbackUrl,
        AccountReference: accountReference,
        TransactionDesc: description || "JuaAfya Payment"
      }

      const response = await fetch(`${baseUrl}/mpesa/stkpush/v1/processrequest`, {
        method: 'POST',
        headers: {
          Authorization: `Bearer ${token}`,
          'Content-Type': 'application/json'
        },
        body: JSON.stringify(payload)
      })

      const data = await response.json()
      if (!response.ok) throw new Error(data.errorMessage || 'STK push failed')

      return new Response(JSON.stringify({
        status: true,
        data: {
          checkoutRequestId: data.CheckoutRequestID,
          reference: data.CheckoutRequestID,
          message: data.CustomerMessage || 'STK prompt sent successfully'
        }
      }), { headers: { ...corsHeaders, "Content-Type": "application/json" } })
    }

    if (action === 'query') {
      if (!checkoutRequestId) throw new Error('Missing checkoutRequestId')

      const timestamp = getTimestamp()
      const password = buildStkPassword(shortcode, passkey, timestamp)
      const payload = {
        BusinessShortCode: shortcode,
        Password: password,
        Timestamp: timestamp,
        CheckoutRequestID: checkoutRequestId
      }

      const response = await fetch(`${baseUrl}/mpesa/stkpushquery/v1/query`, {
        method: 'POST',
        headers: {
          Authorization: `Bearer ${token}`,
          'Content-Type': 'application/json'
        },
        body: JSON.stringify(payload)
      })

      const data = await response.json()
      if (!response.ok) throw new Error(data.errorMessage || 'STK query failed')

      return new Response(JSON.stringify({
        status: true,
        data: {
          checkoutRequestId,
          status: data.ResultCode === '0' || data.ResultCode === 0 ? 'Success' : 'Failed',
          message: data.ResultDesc
        }
      }), { headers: { ...corsHeaders, "Content-Type": "application/json" } })
    }

    throw new Error(`Unsupported action: ${action}`)
  } catch (error: any) {
    return new Response(JSON.stringify({ status: false, message: error.message || 'M-Pesa error' }), { status: 400, headers: { ...corsHeaders, "Content-Type": "application/json" } })
  }
})

async function getAccessToken(baseUrl: string, consumerKey: string, consumerSecret: string) {
  const credentials = btoa(`${consumerKey}:${consumerSecret}`)
  const response = await fetch(`${baseUrl}/oauth/v1/generate?grant_type=client_credentials`, {
    headers: { Authorization: `Basic ${credentials}` }
  })
  const data = await response.json()
  if (!response.ok || !data.access_token) {
    throw new Error(data.errorMessage || 'Failed to get access token')
  }
  return data.access_token as string
}
