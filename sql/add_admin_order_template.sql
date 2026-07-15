-- Add WhatsApp template for admin-placed orders
-- This template is sent to sellers when admin places an order on behalf of a retailer

INSERT INTO whatsapp_template_config (
  id,
  template_key,
  template_name,
  authkey_template_id,
  category,
  description,
  variable_count,
  variable_mapping,
  is_automatic,
  is_enabled,
  trigger_event,
  trigger_conditions,
  send_time_preference,
  cooldown_minutes,
  max_sends_per_day,
  created_at,
  updated_at
) VALUES (
  gen_random_uuid(),
  'ADMIN_ORDER_PLACED',
  'Admin Order Placed - Seller Notification',
  'YOUR_AUTHKEY_TEMPLATE_ID_HERE',  -- Replace with actual Authkey.io template ID after approval
  'order',
  'Sent to seller when admin places an order on behalf of a retailer. Contains order number, retailer details, items list, and total amount.',
  4,
  '{
    "1": "order_number",
    "2": "retailer_name",
    "3": "total_amount",
    "4": "items_list"
  }'::jsonb,
  false,
  true,
  'admin.order.created',
  '{}'::jsonb,
  'immediate',
  0,
  50,
  NOW(),
  NOW()
)
ON CONFLICT (template_key) DO UPDATE SET
  template_name = EXCLUDED.template_name,
  description = EXCLUDED.description,
  variable_count = EXCLUDED.variable_count,
  variable_mapping = EXCLUDED.variable_mapping,
  category = EXCLUDED.category,
  updated_at = NOW();
