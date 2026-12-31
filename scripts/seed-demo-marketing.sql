-- SOLO DESARROLLO LOCAL: datos ficticios para capturas de marketing.
-- Los importes price_cents y demás montos están expresados en pesos COP enteros.
BEGIN;

-- La semilla no debe ejecutarse en otra base ni sobre un servidor remoto.
DO $$
BEGIN
  IF current_database() <> 'vitalsync_local'
     OR (inet_server_addr() IS NOT NULL AND NOT (inet_server_addr() <<= inet '127.0.0.0/8' OR inet_server_addr() = inet '::1')) THEN
    RAISE EXCEPTION 'Esta semilla solo se permite en vitalsync_local en localhost';
  END IF;
END $$;

INSERT INTO tenants (slug, name, status, plan)
VALUES ('aura-spa', 'Aura Spa & Wellness', 'active', 'business')
ON CONFLICT (slug) DO UPDATE SET name=EXCLUDED.name, status=EXCLUDED.status;

INSERT INTO tenant_subscriptions (tenant_id, plan, status, current_period_start, current_period_end, mp_preapproval_id)
SELECT id, 'extra', 'active', current_date, current_date+365, NULL FROM tenants WHERE slug='aura-spa'
ON CONFLICT (tenant_id) DO UPDATE SET plan='extra', status='active', current_period_start=current_date,
  current_period_end=current_date+365, mp_preapproval_id=NULL;

INSERT INTO locations (tenant_id, name, slug, city, timezone)
SELECT t.id, v.name, v.slug, v.city, 'America/Bogota'
FROM tenants t CROSS JOIN (VALUES
  ('Medellín El Poblado','el-poblado','Medellín'), ('Envigado','envigado','Envigado')
) v(name,slug,city)
WHERE t.slug='aura-spa' AND NOT EXISTS (SELECT 1 FROM locations x WHERE x.tenant_id=t.id AND x.slug=v.slug);

INSERT INTO staff (tenant_id, location_id, name, color)
SELECT t.id, l.id, v.name, v.color
FROM tenants t JOIN locations l ON l.tenant_id=t.id JOIN (VALUES
  ('Valentina Restrepo','el-poblado','#B47E83'), ('Camila Salazar','el-poblado','#9C8DB1'),
  ('Santiago Mejía','el-poblado','#759C91'), ('Juliana Ramírez','envigado','#D3A76C'),
  ('Daniela Castaño','envigado','#7C9FB0')
) v(name,slug,color) ON l.slug=v.slug
WHERE t.slug='aura-spa' AND NOT EXISTS (SELECT 1 FROM staff x WHERE x.tenant_id=t.id AND x.name=v.name);

INSERT INTO services (tenant_id, name, duration_minutes, price_cents)
SELECT t.id, v.name, v.duration, v.price FROM tenants t CROSS JOIN (VALUES
  ('Masaje relajante',60,120000), ('Masaje descontracturante',60,150000),
  ('Masaje con piedras calientes',90,190000), ('Aromaterapia corporal',60,135000),
  ('Limpieza facial profunda',60,140000), ('Hidratación facial',45,110000),
  ('Exfoliación corporal',45,95000), ('Drenaje linfático',60,130000),
  ('Ritual de chocolate',90,210000), ('Reflexología podal',45,85000)
) v(name,duration,price)
WHERE t.slug='aura-spa' AND NOT EXISTS (SELECT 1 FROM services x WHERE x.tenant_id=t.id AND x.name=v.name);

INSERT INTO staff_services (staff_id, service_id)
SELECT s.id, sv.id FROM staff s JOIN services sv ON sv.tenant_id=s.tenant_id
JOIN tenants t ON t.id=s.tenant_id WHERE t.slug='aura-spa'
ON CONFLICT (staff_id,service_id) DO NOTHING;

INSERT INTO availability_rules (tenant_id, staff_id, location_id, day_of_week, start_time, end_time)
SELECT s.tenant_id, s.id, s.location_id, d.day, '09:00', '19:00'
FROM staff s JOIN tenants t ON t.id=s.tenant_id CROSS JOIN generate_series(1,6) d(day)
WHERE t.slug='aura-spa' AND NOT EXISTS (SELECT 1 FROM availability_rules a WHERE a.staff_id=s.id AND a.day_of_week=d.day);

INSERT INTO clients (tenant_id, name, phone, email, city, country)
SELECT t.id, (ARRAY['Mariana','Valeria','Isabella','Gabriela','Sara','Laura','Daniela','Natalia',
  'Andrés','Sebastián','Felipe','Juan','Alejandra','Paula','Carolina','Manuela','Sofía','Lucía',
  'Mateo','Nicolás','Julián','David','Catalina','Verónica','Claudia','Diana','Marcela','Adriana',
  'Esteban','Tomás','Santiago','Camilo','Ana','Elena','Luisa','Juliana','María','Pilar','Lina','Mónica'])[n]
  || ' ' || (ARRAY['Gómez','López','Torres','Ríos','Vargas','Castro','Muñoz','Suárez'])[1+(n-1)%8],
  '300 000 ' || lpad(n::text,4,'0'), 'cliente' || lpad(n::text,2,'0') || '@example.com',
  CASE WHEN n%2=0 THEN 'Envigado' ELSE 'Medellín' END, 'CO'
FROM tenants t CROSS JOIN generate_series(1,40) n
WHERE t.slug='aura-spa' AND NOT EXISTS (
  SELECT 1 FROM clients x WHERE x.tenant_id=t.id AND x.email='cliente' || lpad(n::text,2,'0') || '@example.com');

INSERT INTO products (tenant_id, sku, name, price_cents, cost_cents, stock_qty)
SELECT t.id, v.sku, v.name, v.price, v.cost, v.stock FROM tenants t CROSS JOIN (VALUES
  ('AURA-01','Aceite relajante de lavanda',65000,30000,24),
  ('AURA-02','Crema hidratante corporal',78000,38000,18),
  ('AURA-03','Exfoliante de café',58000,25000,16),
  ('AURA-04','Mascarilla facial de arcilla',45000,18000,22),
  ('AURA-05','Sales de baño aromáticas',42000,17000,30),
  ('AURA-06','Sérum facial hidratante',95000,48000,12),
  ('AURA-07','Vela aromática de vainilla',55000,26000,15),
  ('AURA-08','Protector solar facial',89000,43000,20)
) v(sku,name,price,cost,stock)
WHERE t.slug='aura-spa' AND NOT EXISTS (SELECT 1 FROM products x WHERE x.tenant_id=t.id AND x.sku=v.sku);

INSERT INTO service_packages (tenant_id, name, description, price_cents)
SELECT t.id, v.name, v.description, v.price FROM tenants t CROSS JOIN (VALUES
  ('Ritual de bienestar','Masaje relajante y limpieza facial profunda',235000),
  ('Pausa renovadora','Aromaterapia corporal e hidratación facial',220000)
) v(name,description,price)
WHERE t.slug='aura-spa' AND NOT EXISTS (SELECT 1 FROM service_packages x WHERE x.tenant_id=t.id AND x.name=v.name);
INSERT INTO package_items (package_id, service_id, sessions)
SELECT p.id, s.id, 1 FROM tenants t JOIN service_packages p ON p.tenant_id=t.id
JOIN (VALUES ('Ritual de bienestar','Masaje relajante'), ('Ritual de bienestar','Limpieza facial profunda'),
             ('Pausa renovadora','Aromaterapia corporal'), ('Pausa renovadora','Hidratación facial')) v(package_name,service_name)
  ON v.package_name=p.name JOIN services s ON s.tenant_id=t.id AND s.name=v.service_name
WHERE t.slug='aura-spa' AND NOT EXISTS (SELECT 1 FROM package_items x WHERE x.package_id=p.id AND x.service_id=s.id);

-- IDs reproducibles mantienen las mismas 60 citas al volver a ejecutar la semilla.
-- Tres bloques separados por día; cada profesional tiene a lo sumo una cita diaria.
CREATE TEMP TABLE demo_citas ON COMMIT DROP AS
SELECT n, t.id tenant_id, st.id staff_id, st.location_id, c.id client_id, sv.id service_id,
       sv.price_cents, sv.duration_minutes,
       ((current_date + ((n-1)/3 - 14))::timestamp + make_interval(hours => 9 + ((n-1)%3)*3)) AT TIME ZONE 'America/Bogota' start_at,
       CASE WHEN n<=36 THEN 'completed' WHEN n%5=0 THEN 'cancelled' WHEN n%2=0 THEN 'confirmed' ELSE 'pending' END::booking_status status,
       md5('spa-demo-booking-' || n)::uuid booking_id,
       md5('spa-demo-order-' || n)::uuid order_id
FROM generate_series(1,60) n JOIN tenants t ON t.slug='aura-spa'
JOIN staff st ON st.tenant_id=t.id AND st.name=(ARRAY['Valentina Restrepo','Camila Salazar','Santiago Mejía','Juliana Ramírez','Daniela Castaño'])[1+(n-1)%5]
JOIN clients c ON c.tenant_id=t.id AND c.email='cliente' || lpad((1+(n-1)%40)::text,2,'0') || '@example.com'
JOIN services sv ON sv.tenant_id=t.id AND sv.name=(ARRAY['Masaje relajante','Masaje descontracturante','Masaje con piedras calientes','Aromaterapia corporal','Limpieza facial profunda','Hidratación facial','Exfoliación corporal','Drenaje linfático','Ritual de chocolate','Reflexología podal'])[1+(n-1)%10];

INSERT INTO bookings (id, tenant_id, client_id, staff_id, location_id, start_at, end_at, status, notes)
SELECT booking_id, tenant_id, client_id, staff_id, location_id, start_at,
       start_at + make_interval(mins => duration_minutes), status, 'Semilla ficticia de marketing'
FROM demo_citas d WHERE NOT EXISTS (SELECT 1 FROM bookings b WHERE b.id=d.booking_id)
  AND NOT EXISTS (SELECT 1 FROM bookings b WHERE b.staff_id=d.staff_id
    AND b.start_at < d.start_at + make_interval(mins => d.duration_minutes) AND b.end_at > d.start_at);

INSERT INTO booking_services (booking_id, service_id, price_cents, duration_minutes)
SELECT d.booking_id, d.service_id, d.price_cents, d.duration_minutes FROM demo_citas d
JOIN bookings b ON b.id=d.booking_id AND b.tenant_id=d.tenant_id
WHERE NOT EXISTS (SELECT 1 FROM booking_services x WHERE x.booking_id=d.booking_id AND x.service_id=d.service_id);

-- Una orden cerrada y un pago completado por cada una de las primeras 25 citas completadas.
INSERT INTO orders (id, tenant_id, client_id, location_id, subtotal_cents, total_cents, status, opened_at, closed_at)
SELECT d.order_id, d.tenant_id, b.client_id, b.location_id, bs.price_cents, bs.price_cents, 'closed', b.start_at, b.end_at
FROM demo_citas d JOIN bookings b ON b.id=d.booking_id AND b.tenant_id=d.tenant_id AND b.status='completed'
JOIN booking_services bs ON bs.booking_id=b.id AND bs.service_id=d.service_id
WHERE d.n<=25 ON CONFLICT (id) DO NOTHING;
INSERT INTO order_items (order_id, item_type, item_id, qty, unit_price_cents, total_cents, booking_id, staff_id)
SELECT o.id, 'service', bs.service_id, 1, bs.price_cents, bs.price_cents, b.id, b.staff_id::text
FROM demo_citas d JOIN orders o ON o.id=d.order_id AND o.tenant_id=d.tenant_id
JOIN bookings b ON b.id=d.booking_id AND b.tenant_id=d.tenant_id
JOIN booking_services bs ON bs.booking_id=b.id AND bs.service_id=d.service_id
WHERE d.n<=25 AND NOT EXISTS (SELECT 1 FROM order_items x WHERE x.order_id=o.id AND x.booking_id=b.id);
INSERT INTO payments (order_id, gateway, amount_cents, status, paid_at)
SELECT o.id, 'cash', o.total_cents, 'completed', o.closed_at FROM demo_citas d
JOIN orders o ON o.id=d.order_id AND o.tenant_id=d.tenant_id WHERE d.n<=25
AND NOT EXISTS (SELECT 1 FROM payments p WHERE p.order_id=o.id);

-- Semana vitrina: agenda densa (ayer → +5 días) para capturas de marketing.
-- 5 profesionales × 6 franjas; se omite ~1 de cada 4 para que no se vea artificial.
CREATE TEMP TABLE demo_vitrina ON COMMIT DROP AS
SELECT t.id tenant_id, st.id staff_id, st.location_id, c.id client_id, sv.id service_id,
       sv.price_cents, LEAST(sv.duration_minutes, 80) duration_minutes,
       ((current_date + dd)::timestamp + make_interval(mins => (ARRAY[540,630,720,840,930,1020])[slot])) AT TIME ZONE 'America/Bogota' start_at,
       (CASE WHEN dd < 0 THEN 'completed' WHEN (dd+slot+si)%3=0 THEN 'pending' ELSE 'confirmed' END)::booking_status status,
       md5('spa-demo-vitrina-' || dd || '-' || slot || '-' || si)::uuid booking_id
FROM generate_series(-1,5) dd CROSS JOIN generate_series(1,6) slot CROSS JOIN generate_series(1,5) si
JOIN tenants t ON t.slug='aura-spa'
JOIN staff st ON st.tenant_id=t.id AND st.name=(ARRAY['Valentina Restrepo','Camila Salazar','Santiago Mejía','Juliana Ramírez','Daniela Castaño'])[si]
JOIN clients c ON c.tenant_id=t.id AND c.email='cliente' || lpad((1+((dd+1)*30+slot*5+si)%40)::text,2,'0') || '@example.com'
JOIN services sv ON sv.tenant_id=t.id AND sv.name=(ARRAY['Masaje relajante','Masaje descontracturante','Masaje con piedras calientes','Aromaterapia corporal','Limpieza facial profunda','Hidratación facial','Exfoliación corporal','Drenaje linfático','Ritual de chocolate','Reflexología podal'])[1+(slot*3+si+dd+1)%10]
WHERE (dd*7+slot*3+si)%4 <> 0;

INSERT INTO bookings (id, tenant_id, client_id, staff_id, location_id, start_at, end_at, status, notes)
SELECT booking_id, tenant_id, client_id, staff_id, location_id, start_at,
       start_at + make_interval(mins => duration_minutes), status, 'Semilla ficticia de marketing'
FROM demo_vitrina d WHERE NOT EXISTS (SELECT 1 FROM bookings b WHERE b.id=d.booking_id)
  AND NOT EXISTS (SELECT 1 FROM bookings b WHERE b.staff_id=d.staff_id
    AND b.start_at < d.start_at + make_interval(mins => d.duration_minutes) AND b.end_at > d.start_at);

INSERT INTO booking_services (booking_id, service_id, price_cents, duration_minutes)
SELECT d.booking_id, d.service_id, d.price_cents, d.duration_minutes FROM demo_vitrina d
JOIN bookings b ON b.id=d.booking_id
WHERE NOT EXISTS (SELECT 1 FROM booking_services x WHERE x.booking_id=d.booking_id);

COMMIT;
-- Uso: psql -h localhost -U juanvasquez -d vitalsync_local -f scripts/seed-demo-marketing.sql
