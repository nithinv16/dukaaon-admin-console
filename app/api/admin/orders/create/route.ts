import { NextRequest, NextResponse } from 'next/server';
import { createClient } from '@supabase/supabase-js';

function getSupabaseAdmin() {
  const supabaseUrl = process.env.NEXT_PUBLIC_SUPABASE_URL;
  const supabaseServiceRoleKey = process.env.SUPABASE_SERVICE_ROLE_KEY;

  if (!supabaseUrl || !supabaseServiceRoleKey) {
    throw new Error('Missing Supabase environment variables');
  }

  return createClient(supabaseUrl, supabaseServiceRoleKey, {
    auth: { autoRefreshToken: false, persistSession: false }
  });
}

async function sendWhatsAppTemplate(
  phoneNumber: string,
  templateId: string,
  variables: Record<string, string>
) {
  const authkeyApiKey = process.env.AUTHKEY_API_KEY;
  const authkeySenderId = process.env.AUTHKEY_SENDER_ID;

  if (!authkeyApiKey) {
    throw new Error('AUTHKEY_API_KEY not configured');
  }

  const cleanPhone = phoneNumber.replace(/\D/g, '');
  let mobile = cleanPhone;
  let country_code = '91';

  if (cleanPhone.length > 10) {
    if (cleanPhone.startsWith('91')) {
      country_code = '91';
      mobile = cleanPhone.substring(2);
    } else {
      country_code = cleanPhone.substring(0, 2);
      mobile = cleanPhone.substring(2);
    }
  }

  // Build bodyValues from variables: { "1": "value1", "2": "value2" }
  const bodyValues: Record<string, string> = {};
  const varCount = Object.keys(variables).length;
  for (let i = 1; i <= varCount; i++) {
    bodyValues[String(i)] = variables[String(i)] || '-';
  }

  const payload: any = {
    country_code: country_code,
    mobile: mobile,
    wid: templateId,
    type: 'text',
    bodyValues: bodyValues,
  };

  console.log('Sending WhatsApp template to seller:', `+${country_code} ${mobile}`, 'template:', templateId);
  console.log('Payload:', JSON.stringify(payload, null, 2));

  const response = await fetch('https://console.authkey.io/restapi/requestjson.php', {
    method: 'POST',
    headers: {
      'Content-Type': 'application/json',
      'Authorization': `Basic ${authkeyApiKey}`,
    },
    body: JSON.stringify(payload),
  });

  const result = await response.json();
  console.log('Authkey Response:', JSON.stringify(result));

  if (!response.ok || result.status === 'error' || result.Message === 'Connection Error') {
    throw new Error(result.Message || result.message || 'Failed to send WhatsApp message');
  }

  return {
    success: true,
    messageId: result.message_id || result.id || result.MessageId,
    response: result,
  };
}

function formatItemsList(
  items: Array<{ product_name: string; quantity: number; price: number; is_custom?: boolean }>
): string {
  return items.map((item, index) => {
    return `${item.product_name} x${item.quantity}`;
  }).join(', ');
}

function formatOrderSummary(
  items: Array<{ product_name: string; quantity: number; price: number; is_custom?: boolean }>,
  totalAmount: number,
  deliveryAddress: string,
  notes?: string
): string {
  const itemsStr = items.map((item, index) => {
    const customTag = item.is_custom ? '(Custom)' : '';
    return `${index + 1}.${item.product_name} ${customTag} Qty:${item.quantity} Rs.${item.price.toFixed(0)}`.trim();
  }).join(', ');

  let summary = `Items: ${itemsStr} | Total: Rs.${totalAmount.toFixed(0)} | Delivery: ${deliveryAddress || '-'}`;
  if (notes) summary += ` | Notes: ${notes}`;
  return summary;
}

export async function POST(request: NextRequest) {
  try {
    const body = await request.json();
    const {
      retailer_id,
      seller_id,
      items,
      delivery_address,
      notes,
      send_whatsapp = true,
    } = body;

    if (!retailer_id || !seller_id || !items || items.length === 0) {
      return NextResponse.json(
        { error: 'retailer_id, seller_id, and items are required' },
        { status: 400 }
      );
    }

    const supabase = getSupabaseAdmin();

    const totalAmount = items.reduce(
      (sum: number, item: any) => sum + item.quantity * item.price,
      0
    );

    const orderNumber = `ADM${Date.now()}`;

    const orderItems = items.map((item: any) => ({
      product_id: item.product_id || null,
      product_name: item.product_name,
      quantity: item.quantity,
      price: item.price,
      is_custom: item.is_custom || false,
    }));

    const { data: order, error: orderError } = await supabase
      .from('orders')
      .insert({
        order_number: orderNumber,
        retailer_id: retailer_id,
        seller_id: seller_id,
        total_amount: totalAmount,
        status: 'pending',
        delivery_address: delivery_address || '',
        items: orderItems,
        notes: notes || null,
        created_at: new Date().toISOString(),
      })
      .select()
      .single();

    if (orderError) {
      console.error('Error creating order:', orderError);
      return NextResponse.json(
        { error: 'Failed to create order: ' + orderError.message },
        { status: 500 }
      );
    }

    let whatsappResult = null;
    let whatsappError = null;

    if (send_whatsapp) {
      const { data: retailerData } = await supabase
        .from('profiles')
        .select('phone_number, business_details')
        .eq('id', retailer_id)
        .single();

      const { data: sellerData } = await supabase
        .from('profiles')
        .select('phone_number')
        .eq('id', seller_id)
        .single();

      if (sellerData?.phone_number) {
        const businessDetails = typeof retailerData?.business_details === 'string'
          ? JSON.parse(retailerData.business_details || '{}')
          : retailerData?.business_details || {};

        const retailerName = businessDetails.shopName ||
          businessDetails.business_name ||
          businessDetails.ownerName ||
          retailerData?.phone_number ||
          'Unknown Retailer';

        const itemsList = formatItemsList(orderItems);

        // Fetch template config - use NEW_ORDER_RECEIVED (already approved and working)
        const { data: templateConfig } = await supabase
          .from('whatsapp_template_config')
          .select('authkey_template_id, template_name, is_enabled, variable_count')
          .eq('template_key', 'NEW_ORDER_RECEIVED')
          .eq('is_enabled', true)
          .single();

        if (!templateConfig || !templateConfig.authkey_template_id) {
          whatsappError = 'NEW_ORDER_RECEIVED template not configured or not enabled.';
        } else {
          // Same 4-variable format as main app:
          // {1}=Order#, {2}=Customer, {3}=Total, {4}=Items
          const templateVariables: Record<string, string> = {
            '1': orderNumber,
            '2': retailerName,
            '3': `₹${totalAmount.toLocaleString('en-IN')}`,
            '4': itemsList,
          };

          const messageContent = `[Template: ${templateConfig.template_name}] Order #${orderNumber} | Retailer: ${retailerName} | Total: Rs.${totalAmount.toFixed(2)}`;

          try {
            whatsappResult = await sendWhatsAppTemplate(
              sellerData.phone_number,
              templateConfig.authkey_template_id,
              templateVariables
            );

            await supabase.from('whatsapp_messages').insert({
              phone_number: sellerData.phone_number,
              direction: 'outbound',
              message_type: 'template',
              content: messageContent,
              template_key: 'ADMIN_ORDER_PLACED',
              template_variables: templateVariables,
              status: 'sent',
              authkey_message_id: whatsappResult.messageId,
              created_at: new Date().toISOString(),
            });

            await supabase.from('whatsapp_template_sends').insert({
              template_key: 'ADMIN_ORDER_PLACED',
              phone_number: sellerData.phone_number,
              variables_used: templateVariables,
              status: 'sent',
              authkey_response: whatsappResult.response,
              created_at: new Date().toISOString(),
            });
          } catch (err: any) {
            whatsappError = err.message;
            console.error('WhatsApp send failed:', err);

            await supabase.from('whatsapp_messages').insert({
              phone_number: sellerData.phone_number,
              direction: 'outbound',
              message_type: 'template',
              content: messageContent,
              template_key: 'ADMIN_ORDER_PLACED',
              template_variables: templateVariables,
              status: 'failed',
              error_message: err.message,
              created_at: new Date().toISOString(),
            });

            await supabase.from('whatsapp_template_sends').insert({
              template_key: 'ADMIN_ORDER_PLACED',
              phone_number: sellerData.phone_number,
              variables_used: templateVariables,
              status: 'failed',
              error_message: err.message,
              created_at: new Date().toISOString(),
            });
          }
        }
      } else {
        whatsappError = 'Seller phone number not found';
      }
    }

    return NextResponse.json({
      success: true,
      order,
      whatsapp: {
        sent: !!whatsappResult,
        error: whatsappError,
      },
    });
  } catch (error: any) {
    console.error('Create order error:', error);
    return NextResponse.json(
      { error: error.message || 'Failed to create order' },
      { status: 500 }
    );
  }
}
