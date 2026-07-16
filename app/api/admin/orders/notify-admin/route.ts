import { NextRequest, NextResponse } from 'next/server';
import { createClient } from '@supabase/supabase-js';

const ADMIN_WHATSAPP_NUMBER = '+918089668552';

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

async function sendWhatsAppMessage(phoneNumber: string, message: string) {
  const authkeyApiKey = process.env.AUTHKEY_API_KEY;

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

  const payload = {
    country_code,
    mobile,
    message,
    type: 'text',
  };

  const response = await fetch('https://console.authkey.io/restapi/requestjson.php', {
    method: 'POST',
    headers: {
      'Content-Type': 'application/json',
      'Authorization': `Basic ${authkeyApiKey}`,
    },
    body: JSON.stringify(payload),
  });

  const result = await response.json();

  if (!response.ok || result.status === 'error' || result.Message === 'Connection Error') {
    throw new Error(result.Message || result.message || 'Failed to send WhatsApp message');
  }

  return {
    success: true,
    messageId: result.message_id || result.id || result.MessageId,
    response: result,
  };
}

async function sendWhatsAppTemplate(phoneNumber: string, templateId: string, variables: Record<string, string>) {
  const authkeyApiKey = process.env.AUTHKEY_API_KEY;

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

  const bodyValues: Record<string, string> = {};
  const varCount = Object.keys(variables).length;
  for (let i = 1; i <= varCount; i++) {
    bodyValues[String(i)] = variables[String(i)] || '-';
  }

  const payload = {
    country_code,
    mobile,
    wid: templateId,
    type: 'text',
    bodyValues,
  };

  const response = await fetch('https://console.authkey.io/restapi/requestjson.php', {
    method: 'POST',
    headers: {
      'Content-Type': 'application/json',
      'Authorization': `Basic ${authkeyApiKey}`,
    },
    body: JSON.stringify(payload),
  });

  const result = await response.json();

  if (!response.ok || result.status === 'error' || result.Message === 'Connection Error') {
    throw new Error(result.Message || result.message || 'Failed to send WhatsApp template');
  }

  return {
    success: true,
    messageId: result.message_id || result.id || result.MessageId,
    response: result,
  };
}

export async function POST(request: NextRequest) {
  try {
    const body = await request.json();
    const { order_id, order_number, total_amount, retailer_id, seller_id, items_count } = body;

    if (!order_id) {
      return NextResponse.json(
        { error: 'order_id is required' },
        { status: 400 }
      );
    }

    const supabase = getSupabaseAdmin();
    const orderNum = order_number || `#${order_id.slice(-8)}`;

    // Fetch retailer details (shop name & place)
    let retailerShopName = 'Unknown';
    let retailerPlace = '';
    if (retailer_id) {
      const { data: retailerData } = await supabase
        .from('profiles')
        .select('phone_number, business_details')
        .eq('id', retailer_id)
        .single();

      if (retailerData) {
        const bd = typeof retailerData.business_details === 'string'
          ? JSON.parse(retailerData.business_details || '{}')
          : retailerData.business_details || {};
        retailerShopName = bd.shopName || bd.business_name || bd.ownerName || retailerData.phone_number || 'Unknown';
        retailerPlace = bd.place || bd.city || bd.area || bd.address || '';
      }
    }

    // Fetch seller details
    let sellerName = 'N/A';
    if (seller_id) {
      const { data: sellerProfile } = await supabase
        .from('profiles')
        .select('business_details')
        .eq('id', seller_id)
        .single();

      if (sellerProfile) {
        const sd = typeof sellerProfile.business_details === 'string'
          ? JSON.parse(sellerProfile.business_details || '{}')
          : sellerProfile.business_details || {};
        sellerName = sd.business_name || sd.shopName || sd.ownerName || 'N/A';
      }

      // Also try seller_details table
      if (sellerName === 'N/A') {
        const { data: sellerDetails } = await supabase
          .from('seller_details')
          .select('business_name, owner_name')
          .eq('user_id', seller_id)
          .single();

        if (sellerDetails) {
          sellerName = sellerDetails.business_name || sellerDetails.owner_name || 'N/A';
        }
      }
    }

    // Try template-based sending first
    const { data: templateConfig } = await supabase
      .from('whatsapp_template_config')
      .select('authkey_template_id, template_name, is_enabled')
      .eq('template_key', 'ADMIN_NEW_ORDER_ALERT')
      .eq('is_enabled', true)
      .single();

    let whatsappResult;
    let messageContent = '';
    let messageType = 'text';

    if (templateConfig?.authkey_template_id) {
      const templateVariables: Record<string, string> = {
        '1': orderNum,
        '2': retailerShopName,
        '3': retailerPlace || 'N/A',
        '4': sellerName,
        '5': `Rs.${total_amount?.toLocaleString('en-IN') || '0'}`,
        '6': `${items_count || 0} item(s)`,
      };

      whatsappResult = await sendWhatsAppTemplate(ADMIN_WHATSAPP_NUMBER, templateConfig.authkey_template_id, templateVariables);
      messageContent = `[Template: ${templateConfig.template_name}] New order ${orderNum} from ${retailerShopName}, ${retailerPlace} | Seller: ${sellerName} | Rs.${total_amount || 0}`;
      messageType = 'template';

      await supabase.from('whatsapp_template_sends').insert({
        template_key: 'ADMIN_NEW_ORDER_ALERT',
        phone_number: ADMIN_WHATSAPP_NUMBER,
        variables_used: templateVariables,
        status: 'sent',
        authkey_response: whatsappResult.response,
        created_at: new Date().toISOString(),
      });
    } else {
      // Fallback to plain text message
      messageContent = `New Order Placed!\n\nOrder: ${orderNum}\nRetailer: ${retailerShopName}${retailerPlace ? `, ${retailerPlace}` : ''}\nSeller: ${sellerName}\nAmount: Rs.${total_amount?.toLocaleString('en-IN') || '0'}\nItems: ${items_count || 0} item(s)\n\nCheck admin console for details.`;
      whatsappResult = await sendWhatsAppMessage(ADMIN_WHATSAPP_NUMBER, messageContent);
    }

    // Log the message
    await supabase.from('whatsapp_messages').insert({
      phone_number: ADMIN_WHATSAPP_NUMBER,
      direction: 'outbound',
      message_type: messageType,
      content: messageContent,
      template_key: messageType === 'template' ? 'ADMIN_NEW_ORDER_ALERT' : null,
      status: 'sent',
      authkey_message_id: whatsappResult.messageId,
      created_at: new Date().toISOString(),
    });

    return NextResponse.json({
      success: true,
      whatsapp: { sent: true },
    });
  } catch (error: any) {
    console.error('Admin notification error:', error);

    // Log failed attempt
    try {
      const supabase = getSupabaseAdmin();
      await supabase.from('whatsapp_messages').insert({
        phone_number: ADMIN_WHATSAPP_NUMBER,
        direction: 'outbound',
        message_type: 'text',
        content: `New order notification (failed to send)`,
        status: 'failed',
        error_message: error.message,
        created_at: new Date().toISOString(),
      });
    } catch (e) {
      console.error('Failed to log error:', e);
    }

    return NextResponse.json(
      { error: error.message || 'Failed to notify admin' },
      { status: 500 }
    );
  }
}
