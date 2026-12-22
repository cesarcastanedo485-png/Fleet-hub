update renters
set vehicle_id = null
where vehicle_id in (select id from vehicles where sample = true)
  and sample = false;

delete from documents where renter_id in (select id from renters where sample = true);
delete from payments where renter_id in (select id from renters where sample = true);
delete from charges where sample = true;
delete from expenses where sample = true;
delete from renters where sample = true;
delete from vehicles where sample = true;

update settings set value = 'cleared' where key = 'sample';
