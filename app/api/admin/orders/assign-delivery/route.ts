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
    const { order_id, delivery_partner_id } = body;

    if (!order_id || !delivery_partner_id) {
      return NextResponse.json(
        { error: 'order_id and delivery_partner_id are required' },
        { status: 400 }
      );
    }

    const supabase = getSupabaseAdmin();

    // Fetch order details
    const { data: order, error: orderError } = await supabase
      .from('orders')
      .select('id, order_number, total_amount, delivery_address, items, status, retailer_id, seller_id')
      .eq('id', order_id)
      .single();

    if (orderError || !order) {
      return NextResponse.json(
        { error: 'Order not found' },
        { status: 404 }
      );
    }

    // Fetch delivery partner details
    const { data: partner, error: partnerError } = await supabase
      .from('delivery_partners')
      .select('id, name, full_name, phone_number, vehicle_type, is_active')
      .eq('id', delivery_partner_id)
      .single();

    if (partnerError || !partner) {
      return NextResponse.json(
        { error: 'Delivery partner not found' },
        { status: 404 }
      );
    }

    // Fetch seller details for pickup info
    const { data: sellerProfile } = await supabase
      .from('profiles')
      .select('phone_number, business_details')
      .eq('id', order.seller_id)
      .single();

    const sellerBd = typeof sellerProfile?.business_details === 'string'
      ? JSON.parse(sellerProfile.business_details || '{}')
      : sellerProfile?.business_details || {};

    const sellerName = sellerBd.business_name || sellerBd.shopName || sellerBd.ownerName || 'Seller';
    const sellerPhone = sellerProfile?.phone_number || '';

    // Update order with delivery partner assignment
    // Try updating with delivery_partner_id column first, fallback to just status update
    let updateError: any = null;
    const { error: err1 } = await supabase
      .from('orders')
      .update({
        delivery_partner_id: delivery_partner_id,
        status: order.status === 'pending' ? 'processing' : order.status,
        updated_at: new Date().toISOString(),
      })
      .eq('id', order_id);

    if (err1) {
      console.warn('delivery_partner_id column may not exist, trying without it:', err1.message);
      const { error: err2 } = await supabase
        .from('orders')
        .update({
          status: order.status === 'pending' ? 'processing' : order.status,
          notes: `Assigned to delivery partner: ${partner.full_name || partner.name} (${partner.phone_number})`,
          updated_at: new Date().toISOString(),
        })
        .eq('id', order_id);

      if (err2) {
        updateError = err2;
      }
    }

    if (updateError) {
      console.error('Error updating order:', updateError);
      return NextResponse.json(
        { error: 'Failed to assign delivery partner: ' + updateError.message },
        { status: 500 }
      );
    }

    // Store assignment in notifications table (if it exists)
    try {
      await supabase.from('notifications').insert({
        user_id: delivery_partner_id,
        title: 'New Delivery Assignment',
        message: `You have been assigned to deliver Order #${order.order_number || order.id.slice(-8)}. Pickup from ${sellerName}. Delivery to: ${order.delivery_address || 'See app for details'}`,
        type: 'delivery_assignment',
        data: { order_id, order_number: order.order_number },
        created_at: new Date().toISOString(),
      });
    } catch (e) {
      console.log('Notifications table insert skipped (table may not exist):', e);
    }

    // Send WhatsApp message to delivery partner (try template first, fallback to text)
    let whatsappResult = null;
    let whatsappError = null;
    const partnerPhone = partner.phone_number;

    if (partnerPhone) {
      const partnerName = partner.full_name || partner.name || 'Partner';
      const orderNum = order.order_number || `#${order.id.slice(-8)}`;
      const deliveryAddr = typeof order.delivery_address === 'string'
        ? order.delivery_address
        : typeof order.delivery_address === 'object' && order.delivery_address
          ? JSON.stringify(order.delivery_address)
          : 'Check app for address';
      const pickupInfo = `${sellerName}${sellerPhone ? ` (${sellerPhone})` : ''}`;

      // Try template-based sending first
      const { data: templateConfig } = await supabase
        .from('whatsapp_template_config')
        .select('authkey_template_id, template_name, is_enabled, variable_count')
        .eq('template_key', 'DELIVERY_ASSIGNED')
        .eq('is_enabled', true)
        .single();

      let messageContent = '';
      let messageType = 'text';

      try {
        if (templateConfig?.authkey_template_id) {
          // Send via template
          const templateVariables: Record<string, string> = {
            '1': partnerName,
            '2': orderNum,
            '3': `Rs.${order.total_amount?.toLocaleString('en-IN') || '0'}`,
            '4': pickupInfo,
            '5': deliveryAddr,
          };

          whatsappResult = await sendWhatsAppTemplate(partnerPhone, templateConfig.authkey_template_id, templateVariables);
          messageContent = `[Template: ${templateConfig.template_name}] Delivery assigned to ${partnerName} for order ${orderNum}`;
          messageType = 'template';

          await supabase.from('whatsapp_template_sends').insert({
            template_key: 'DELIVERY_ASSIGNED',
            phone_number: partnerPhone,
            variables_used: templateVariables,
            status: 'sent',
            authkey_response: whatsappResult.response,
            created_at: new Date().toISOString(),
          });
        } else {
          // Fallback to text message
          messageContent = `Hi ${partnerName},\n\nYou have a new delivery assignment!\n\n📦 Order: ${orderNum}\n💰 Amount: ₹${order.total_amount?.toLocaleString('en-IN') || '0'}\n🏪 Pickup: ${pickupInfo}\n📍 Deliver to: ${deliveryAddr}\n\nPlease confirm and pick up the order. Contact admin if you have any questions.\n\n- DukaaOn Admin`;
          whatsappResult = await sendWhatsAppMessage(partnerPhone, messageContent);
        }

        await supabase.from('whatsapp_messages').insert({
          phone_number: partnerPhone,
          direction: 'outbound',
          message_type: messageType,
          content: messageContent,
          template_key: messageType === 'template' ? 'DELIVERY_ASSIGNED' : null,
          status: 'sent',
          authkey_message_id: whatsappResult.messageId,
          created_at: new Date().toISOString(),
        });
      } catch (err: any) {
        whatsappError = err.message;
        console.error('WhatsApp to delivery partner failed:', err);

        await supabase.from('whatsapp_messages').insert({
          phone_number: partnerPhone,
          direction: 'outbound',
          message_type: messageType,
          content: messageContent || `Delivery assignment notification for order ${orderNum}`,
          status: 'failed',
          error_message: err.message,
          created_at: new Date().toISOString(),
        });
      }
    } else {
      whatsappError = 'Delivery partner phone number not found';
    }

    return NextResponse.json({
      success: true,
      assignment: {
        order_id,
        delivery_partner_id,
        partner_name: partner.full_name || partner.name,
        partner_phone: partner.phone_number,
      },
      whatsapp: {
        sent: !!whatsappResult,
        error: whatsappError,
      },
    });
  } catch (error: any) {
    console.error('Assign delivery error:', error);
    return NextResponse.json(
      { error: error.message || 'Failed to assign delivery partner' },
      { status: 500 }
    );
  }
}
