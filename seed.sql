-- Run after schema.sql. Replace or extend with your real product catalog
-- (or use the migration script to pull it straight from your .xlsm file).

insert into branches (name) values
  ('Boac'), ('Mogpog'), ('Mogpog Bodega'), ('Sta. Cruz'),
  ('Torrijos'), ('Buenavista'), ('Gasan'), ('Gasan Bodega');

insert into products (sku, description, model, capital_price, selling_price, supplier, category, brand) values
  ('PID-00001', '43" LED Television', 'TCL-43S', 12000, 15500, 'TCL Phils.', 'Electronics', 'TCL'),
  ('PID-00002', '7 cu.ft. Refrigerator', 'SR-D7', 15800, 19900, 'Sharp Corp.', 'Appliances', 'Sharp'),
  ('PID-00003', 'Split-type Air Conditioner 1HP', 'AC-1HP', 13500, 17800, 'Hanabishi', 'Appliances', 'Hanabishi'),
  ('PID-00004', 'Automatic Washing Machine 8kg', 'WM-8T', 9800, 12900, 'LG Phils.', 'Appliances', 'LG'),
  ('PID-00005', 'Stand Fan 16-inch', 'SF-16', 900, 1450, 'Asahi', 'Housewares', 'Asahi'),
  ('PID-00006', 'Rice Cooker 1.8L', 'RC-18', 1100, 1650, 'Hanabishi', 'Housewares', 'Hanabishi');

-- Starter stock so the dashboard isn't empty on first load
insert into branch_stock (branch_id, product_id, quantity)
select b.id, p.id, 6
from branches b cross join products p;
