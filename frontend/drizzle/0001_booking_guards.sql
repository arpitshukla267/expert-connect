CREATE TRIGGER booking_insert_guard BEFORE INSERT ON bookings BEGIN
 SELECT CASE WHEN NEW.end_at<=NEW.start_at OR NEW.total!=NEW.amount+NEW.fee+NEW.tax OR NEW.commission<0 OR NEW.commission>NEW.amount OR NEW.amount<0 THEN RAISE(ABORT,'invalid_booking') END;
 SELECT CASE WHEN NOT EXISTS(SELECT 1 FROM services WHERE id=NEW.service_id AND expert_id=NEW.expert_id) THEN RAISE(ABORT,'invalid_service') END;
 SELECT CASE WHEN NEW.status IN ('CONFIRMED','RESCHEDULED','PENDING_PAYMENT') AND EXISTS(SELECT 1 FROM bookings b WHERE b.expert_id=NEW.expert_id AND b.start_at<NEW.end_at AND b.end_at>NEW.start_at AND (b.status IN ('CONFIRMED','RESCHEDULED') OR (b.status='PENDING_PAYMENT' AND b.expires_at>unixepoch()))) THEN RAISE(ABORT,'slot_conflict') END;
END;
--> statement-breakpoint
CREATE TRIGGER booking_update_guard BEFORE UPDATE ON bookings BEGIN
 SELECT CASE WHEN NEW.end_at<=NEW.start_at THEN RAISE(ABORT,'invalid_booking') END;
 SELECT CASE WHEN NEW.status!=OLD.status AND NOT (
 (OLD.status='PENDING_PAYMENT' AND NEW.status IN ('CONFIRMED','CANCELLED_BY_USER','CANCELLED_BY_EXPERT','CANCELLED_BY_ADMIN')) OR
 (OLD.status IN ('CONFIRMED','RESCHEDULED') AND NEW.status IN ('RESCHEDULED','COMPLETED','CANCELLED_BY_USER','CANCELLED_BY_EXPERT','CANCELLED_BY_ADMIN'))
 ) THEN RAISE(ABORT,'booking_changed') END;
 SELECT CASE WHEN NEW.status='CONFIRMED' AND OLD.status='PENDING_PAYMENT' AND OLD.expires_at<=unixepoch() THEN RAISE(ABORT,'reservation_expired') END;
 SELECT CASE WHEN NEW.status='COMPLETED' AND NEW.end_at>unixepoch() THEN RAISE(ABORT,'session_not_finished') END;
 SELECT CASE WHEN NEW.status IN ('CONFIRMED','RESCHEDULED','PENDING_PAYMENT') AND EXISTS(SELECT 1 FROM bookings b WHERE b.id!=NEW.id AND b.expert_id=NEW.expert_id AND b.start_at<NEW.end_at AND b.end_at>NEW.start_at AND (b.status IN ('CONFIRMED','RESCHEDULED') OR (b.status='PENDING_PAYMENT' AND b.expires_at>unixepoch()))) THEN RAISE(ABORT,'slot_conflict') END;
END;
--> statement-breakpoint
CREATE TRIGGER payment_success_guard BEFORE UPDATE ON payments WHEN NEW.status='SUCCESSFUL' AND OLD.status!='SUCCESSFUL' BEGIN
 SELECT CASE WHEN NOT EXISTS(SELECT 1 FROM bookings WHERE id=NEW.booking_id AND status IN ('CONFIRMED','RESCHEDULED') AND total=NEW.amount AND payment_mode=NEW.mode) THEN RAISE(ABORT,'booking_changed') END;
END;
--> statement-breakpoint
CREATE TRIGGER review_guard BEFORE INSERT ON reviews BEGIN
 SELECT CASE WHEN NEW.rating<1 OR NEW.rating>5 OR NOT EXISTS(SELECT 1 FROM bookings WHERE id=NEW.booking_id AND customer_id=NEW.customer_id AND expert_id=NEW.expert_id AND status='COMPLETED') THEN RAISE(ABORT,'review_not_allowed') END;
END;
--> statement-breakpoint
CREATE TRIGGER workshop_capacity BEFORE INSERT ON workshop_bookings WHEN NEW.status='CONFIRMED' BEGIN
 SELECT CASE WHEN NOT EXISTS(SELECT 1 FROM workshops WHERE id=NEW.workshop_id AND published=1 AND start_at>unixepoch()) THEN RAISE(ABORT,'workshop_unavailable') END;
 SELECT CASE WHEN (SELECT COUNT(*) FROM workshop_bookings WHERE workshop_id=NEW.workshop_id AND status='CONFIRMED') >= (SELECT capacity FROM workshops WHERE id=NEW.workshop_id) THEN RAISE(ABORT,'workshop_full') END;
END;
