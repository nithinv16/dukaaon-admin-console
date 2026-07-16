-- WhatsApp templates for delivery partner assignment and admin order notification
-- After running this SQL, you MUST:
-- 1. Create these templates in Authkey.io console (console.authkey.io)
-- 2. Get them approved by WhatsApp (takes 24-48 hours)
-- 3. Update the authkey_template_id values below with the actual IDs from Authkey

-- Template 1: Notify delivery partner of new assignment
-- Suggested template message for Authkey:
-- "Hi {{1}}, you have a new delivery! Order {{2}}, Amount: {{3}}. Pickup: {{4}}. Deliver to: {{5}}. Please confirm pickup."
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
  'DELIVERY_ASSIGNED',
  'Delivery Partner Assignment Notification',
  '',  -- Replace with actual Authkey template ID after approval
  'delivery',
  'Sent to delivery partner when admin assigns them to an order. Contains partner name, order number, amount, pickup location, and delivery address.',
  5,
  '{
    "1": "partner_name",
    "2": "order_number",
    "3": "total_amount",
    "4": "pickup_location",
    "5": "delivery_address"
  }'::jsonb,
  false,
  true,
  'order.delivery_assigned',
  '{}'::jsonb,
  'immediate',
  0,
  100,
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

-- Template 2: Notify admin of new order placed by retailer
-- Suggested template message for Authkey:
-- "New order! Order {{1}} from {{2}}, {{3}}. Seller: {{4}}. Amount: {{5}}. Items: {{6}}. Check admin console."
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
  'ADMIN_NEW_ORDER_ALERT',
  'Admin New Order Alert',
  '',  -- Replace with actual Authkey template ID after approval
  'order',
  'Sent to admin WhatsApp when a retailer places a new order. Contains order number, retailer shop name, retailer place, seller name, amount, and item count.',
  6,
  '{
    "1": "order_number",
    "2": "retailer_shop_name",
    "3": "retailer_place",
    "4": "seller_name",
    "5": "total_amount",
    "6": "items_count"
  }'::jsonb,
  true,
  true,
  'order.created',
  '{}'::jsonb,
  'immediate',
  0,
  200,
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
