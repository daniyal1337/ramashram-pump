-- CreateTable
CREATE TABLE `stations` (
    `id` VARCHAR(64) NOT NULL,
    `code` VARCHAR(32) NOT NULL,
    `name` VARCHAR(160) NOT NULL,
    `address` VARCHAR(255) NULL,
    `phone` VARCHAR(32) NULL,
    `email` VARCHAR(160) NULL,
    `gstin` VARCHAR(32) NULL,
    `dealer_code` VARCHAR(64) NULL,
    `oil_company` VARCHAR(100) NULL,
    `timezone` VARCHAR(64) NOT NULL DEFAULT 'Asia/Kolkata',
    `created_at` DATETIME(3) NOT NULL DEFAULT CURRENT_TIMESTAMP(3),
    `updated_at` DATETIME(3) NOT NULL,

    UNIQUE INDEX `stations_code_key`(`code`),
    PRIMARY KEY (`id`)
) DEFAULT CHARACTER SET utf8mb4 COLLATE utf8mb4_unicode_ci;

-- CreateTable
CREATE TABLE `users` (
    `id` VARCHAR(64) NOT NULL,
    `station_id` VARCHAR(64) NOT NULL,
    `employee_id` VARCHAR(64) NULL,
    `email` VARCHAR(191) NOT NULL,
    `password_hash` VARCHAR(255) NOT NULL,
    `full_name` VARCHAR(120) NOT NULL,
    `phone` VARCHAR(32) NULL,
    `role` ENUM('OWNER', 'MANAGER', 'CASHIER', 'CA') NOT NULL,
    `is_active` BOOLEAN NOT NULL DEFAULT true,
    `last_login_at` DATETIME(3) NULL,
    `created_at` DATETIME(3) NOT NULL DEFAULT CURRENT_TIMESTAMP(3),
    `updated_at` DATETIME(3) NOT NULL,

    UNIQUE INDEX `users_employee_id_key`(`employee_id`),
    UNIQUE INDEX `users_email_key`(`email`),
    INDEX `users_station_id_role_is_active_idx`(`station_id`, `role`, `is_active`),
    PRIMARY KEY (`id`)
) DEFAULT CHARACTER SET utf8mb4 COLLATE utf8mb4_unicode_ci;

-- CreateTable
CREATE TABLE `sessions` (
    `id` VARCHAR(64) NOT NULL,
    `user_id` VARCHAR(64) NOT NULL,
    `token_hash` CHAR(64) NOT NULL,
    `user_agent` VARCHAR(255) NULL,
    `ip_address` VARCHAR(64) NULL,
    `expires_at` DATETIME(3) NOT NULL,
    `revoked_at` DATETIME(3) NULL,
    `created_at` DATETIME(3) NOT NULL DEFAULT CURRENT_TIMESTAMP(3),

    UNIQUE INDEX `sessions_token_hash_key`(`token_hash`),
    INDEX `sessions_user_id_expires_at_idx`(`user_id`, `expires_at`),
    PRIMARY KEY (`id`)
) DEFAULT CHARACTER SET utf8mb4 COLLATE utf8mb4_unicode_ci;

-- CreateTable
CREATE TABLE `idempotency_keys` (
    `id` VARCHAR(64) NOT NULL,
    `station_id` VARCHAR(64) NOT NULL,
    `endpoint` VARCHAR(160) NOT NULL,
    `idempotency_key` VARCHAR(128) NOT NULL,
    `status_code` INTEGER NOT NULL,
    `response_json` JSON NOT NULL,
    `created_at` DATETIME(3) NOT NULL DEFAULT CURRENT_TIMESTAMP(3),

    INDEX `idempotency_keys_created_at_idx`(`created_at`),
    UNIQUE INDEX `idempotency_keys_station_id_endpoint_idempotency_key_key`(`station_id`, `endpoint`, `idempotency_key`),
    PRIMARY KEY (`id`)
) DEFAULT CHARACTER SET utf8mb4 COLLATE utf8mb4_unicode_ci;

-- CreateTable
CREATE TABLE `shift_definitions` (
    `id` VARCHAR(64) NOT NULL,
    `station_id` VARCHAR(64) NOT NULL,
    `shift_number` INTEGER NOT NULL,
    `code` VARCHAR(8) NOT NULL,
    `name` VARCHAR(64) NOT NULL,
    `start_time` CHAR(5) NOT NULL,
    `end_time` CHAR(5) NOT NULL,
    `is_overnight` BOOLEAN NOT NULL DEFAULT false,

    UNIQUE INDEX `shift_definitions_station_id_shift_number_key`(`station_id`, `shift_number`),
    UNIQUE INDEX `shift_definitions_station_id_code_key`(`station_id`, `code`),
    PRIMARY KEY (`id`)
) DEFAULT CHARACTER SET utf8mb4 COLLATE utf8mb4_unicode_ci;

-- CreateTable
CREATE TABLE `fuel_prices` (
    `id` VARCHAR(64) NOT NULL,
    `station_id` VARCHAR(64) NOT NULL,
    `fuel_type` ENUM('MS', 'XP95', 'HSD', 'CNG') NOT NULL,
    `unit` ENUM('L', 'KG') NOT NULL,
    `rate_per_unit` DECIMAL(10, 2) NOT NULL,
    `effective_from` DATETIME(3) NOT NULL,
    `created_at` DATETIME(3) NOT NULL DEFAULT CURRENT_TIMESTAMP(3),

    INDEX `fuel_prices_station_id_fuel_type_effective_from_idx`(`station_id`, `fuel_type`, `effective_from`),
    PRIMARY KEY (`id`)
) DEFAULT CHARACTER SET utf8mb4 COLLATE utf8mb4_unicode_ci;

-- CreateTable
CREATE TABLE `shift_instances` (
    `id` VARCHAR(64) NOT NULL,
    `station_id` VARCHAR(64) NOT NULL,
    `business_date` DATE NOT NULL,
    `shift_number` INTEGER NOT NULL,
    `shift_code` VARCHAR(8) NOT NULL,
    `status` ENUM('OPEN', 'CLOSING', 'CLOSED') NOT NULL DEFAULT 'OPEN',
    `opened_at` DATETIME(3) NOT NULL DEFAULT CURRENT_TIMESTAMP(3),
    `closed_at` DATETIME(3) NULL,
    `closed_by_id` VARCHAR(64) NULL,
    `version` INTEGER NOT NULL DEFAULT 1,

    INDEX `shift_instances_station_id_status_idx`(`station_id`, `status`),
    UNIQUE INDEX `shift_instances_station_id_business_date_shift_number_key`(`station_id`, `business_date`, `shift_number`),
    PRIMARY KEY (`id`)
) DEFAULT CHARACTER SET utf8mb4 COLLATE utf8mb4_unicode_ci;

-- CreateTable
CREATE TABLE `tanks` (
    `id` VARCHAR(64) NOT NULL,
    `station_id` VARCHAR(64) NOT NULL,
    `code` VARCHAR(32) NOT NULL,
    `name` VARCHAR(64) NOT NULL,
    `fuel_type` ENUM('MS', 'XP95', 'HSD') NOT NULL,
    `capacity_litres` DECIMAL(12, 2) NOT NULL,
    `opening_stock_litres` DECIMAL(12, 2) NOT NULL,
    `min_alert_litres` DECIMAL(12, 2) NOT NULL,
    `last_delivery_date` DATE NULL,
    `created_at` DATETIME(3) NOT NULL DEFAULT CURRENT_TIMESTAMP(3),
    `updated_at` DATETIME(3) NOT NULL,

    UNIQUE INDEX `tanks_station_id_code_key`(`station_id`, `code`),
    PRIMARY KEY (`id`)
) DEFAULT CHARACTER SET utf8mb4 COLLATE utf8mb4_unicode_ci;

-- CreateTable
CREATE TABLE `pumps` (
    `id` VARCHAR(64) NOT NULL,
    `station_id` VARCHAR(64) NOT NULL,
    `number` INTEGER NOT NULL,
    `hardware_id` VARCHAR(64) NOT NULL,
    `unit_label` VARCHAR(64) NOT NULL,
    `pump_type` ENUM('LIQUID', 'CNG') NOT NULL DEFAULT 'LIQUID',
    `model` VARCHAR(100) NULL,
    `row_num` INTEGER NOT NULL DEFAULT 1,
    `status` ENUM('ACTIVE', 'MAINTENANCE') NOT NULL DEFAULT 'ACTIVE',
    `created_at` DATETIME(3) NOT NULL DEFAULT CURRENT_TIMESTAMP(3),
    `updated_at` DATETIME(3) NOT NULL,

    UNIQUE INDEX `pumps_station_id_hardware_id_key`(`station_id`, `hardware_id`),
    UNIQUE INDEX `pumps_station_id_number_key`(`station_id`, `number`),
    PRIMARY KEY (`id`)
) DEFAULT CHARACTER SET utf8mb4 COLLATE utf8mb4_unicode_ci;

-- CreateTable
CREATE TABLE `nozzles` (
    `id` VARCHAR(64) NOT NULL,
    `pump_id` VARCHAR(64) NOT NULL,
    `display_code` VARCHAR(32) NOT NULL,
    `fuel_type` ENUM('MS', 'XP95', 'HSD', 'CNG') NOT NULL,
    `side` ENUM('FRONT', 'BACK') NULL,
    `slot` INTEGER NOT NULL,
    `tank_id` VARCHAR(64) NULL,
    `cng_cascade_code` VARCHAR(32) NULL,
    `is_active` BOOLEAN NOT NULL DEFAULT true,

    INDEX `nozzles_tank_id_idx`(`tank_id`),
    UNIQUE INDEX `nozzles_pump_id_display_code_key`(`pump_id`, `display_code`),
    PRIMARY KEY (`id`)
) DEFAULT CHARACTER SET utf8mb4 COLLATE utf8mb4_unicode_ci;

-- CreateTable
CREATE TABLE `employees` (
    `id` VARCHAR(64) NOT NULL,
    `station_id` VARCHAR(64) NOT NULL,
    `emp_code` VARCHAR(32) NOT NULL,
    `name` VARCHAR(120) NOT NULL,
    `role` ENUM('CA', 'CASHIER', 'MANAGER', 'SUPERVISOR', 'OTHER') NOT NULL,
    `designation` VARCHAR(100) NOT NULL,
    `phone` VARCHAR(32) NULL,
    `address` VARCHAR(255) NULL,
    `joined_at` DATE NOT NULL,
    `status` ENUM('ACTIVE', 'ON_LEAVE', 'INACTIVE') NOT NULL DEFAULT 'ACTIVE',
    `monthly_gross` DECIMAL(12, 2) NOT NULL,
    `on_leave` BOOLEAN NOT NULL DEFAULT false,
    `created_at` DATETIME(3) NOT NULL DEFAULT CURRENT_TIMESTAMP(3),
    `updated_at` DATETIME(3) NOT NULL,

    INDEX `employees_station_id_role_status_idx`(`station_id`, `role`, `status`),
    UNIQUE INDEX `employees_station_id_emp_code_key`(`station_id`, `emp_code`),
    PRIMARY KEY (`id`)
) DEFAULT CHARACTER SET utf8mb4 COLLATE utf8mb4_unicode_ci;

-- CreateTable
CREATE TABLE `employee_documents` (
    `id` VARCHAR(64) NOT NULL,
    `employee_id` VARCHAR(64) NOT NULL,
    `doc_type` VARCHAR(80) NOT NULL,
    `status` ENUM('VERIFIED', 'PENDING', 'MISSING') NOT NULL DEFAULT 'MISSING',
    `file_name` VARCHAR(255) NULL,
    `file_type` VARCHAR(100) NULL,
    `file_size` INTEGER NULL,
    `file_url` VARCHAR(512) NULL,
    `verified` BOOLEAN NOT NULL DEFAULT false,
    `uploaded_at` DATETIME(3) NULL,

    UNIQUE INDEX `employee_documents_employee_id_doc_type_key`(`employee_id`, `doc_type`),
    PRIMARY KEY (`id`)
) DEFAULT CHARACTER SET utf8mb4 COLLATE utf8mb4_unicode_ci;

-- CreateTable
CREATE TABLE `attendance_records` (
    `id` VARCHAR(64) NOT NULL,
    `employee_id` VARCHAR(64) NOT NULL,
    `date` DATE NOT NULL,
    `status` ENUM('PRESENT', 'ABSENT', 'HALF_DAY', 'LEAVE') NOT NULL,
    `note` VARCHAR(255) NULL,
    `created_at` DATETIME(3) NOT NULL DEFAULT CURRENT_TIMESTAMP(3),

    UNIQUE INDEX `attendance_records_employee_id_date_key`(`employee_id`, `date`),
    PRIMARY KEY (`id`)
) DEFAULT CHARACTER SET utf8mb4 COLLATE utf8mb4_unicode_ci;

-- CreateTable
CREATE TABLE `payroll_adjustments` (
    `id` VARCHAR(64) NOT NULL,
    `employee_id` VARCHAR(64) NOT NULL,
    `month` CHAR(7) NOT NULL,
    `type` ENUM('INCENTIVE', 'BONUS', 'ADVANCE', 'DEDUCTION') NOT NULL,
    `amount` DECIMAL(12, 2) NOT NULL,
    `note` VARCHAR(255) NULL,
    `created_at` DATETIME(3) NOT NULL DEFAULT CURRENT_TIMESTAMP(3),

    INDEX `payroll_adjustments_employee_id_month_idx`(`employee_id`, `month`),
    PRIMARY KEY (`id`)
) DEFAULT CHARACTER SET utf8mb4 COLLATE utf8mb4_unicode_ci;

-- CreateTable
CREATE TABLE `salary_payments` (
    `id` VARCHAR(64) NOT NULL,
    `employee_id` VARCHAR(64) NOT NULL,
    `month` CHAR(7) NOT NULL,
    `amount` DECIMAL(12, 2) NOT NULL,
    `method` VARCHAR(40) NOT NULL,
    `reference_no` VARCHAR(100) NULL,
    `paid_at` DATETIME(3) NOT NULL,
    `created_at` DATETIME(3) NOT NULL DEFAULT CURRENT_TIMESTAMP(3),

    INDEX `salary_payments_employee_id_month_idx`(`employee_id`, `month`),
    PRIMARY KEY (`id`)
) DEFAULT CHARACTER SET utf8mb4 COLLATE utf8mb4_unicode_ci;

-- CreateTable
CREATE TABLE `pump_assignments` (
    `id` VARCHAR(64) NOT NULL,
    `shift_instance_id` VARCHAR(64) NOT NULL,
    `pump_id` VARCHAR(64) NOT NULL,
    `nozzle_id` VARCHAR(64) NOT NULL,
    `side` ENUM('FRONT', 'BACK') NULL,
    `ca_id` VARCHAR(64) NOT NULL,
    `start_at` DATETIME(3) NOT NULL,
    `end_at` DATETIME(3) NOT NULL,
    `status` ENUM('ACTIVE', 'HANDED_OVER', 'COMPLETED', 'CANCELLED') NOT NULL DEFAULT 'ACTIVE',
    `created_at` DATETIME(3) NOT NULL DEFAULT CURRENT_TIMESTAMP(3),

    INDEX `pump_assignments_nozzle_id_status_start_at_end_at_idx`(`nozzle_id`, `status`, `start_at`, `end_at`),
    INDEX `pump_assignments_shift_instance_id_ca_id_status_idx`(`shift_instance_id`, `ca_id`, `status`),
    PRIMARY KEY (`id`)
) DEFAULT CHARACTER SET utf8mb4 COLLATE utf8mb4_unicode_ci;

-- CreateTable
CREATE TABLE `ca_handovers` (
    `id` VARCHAR(64) NOT NULL,
    `assignment_id` VARCHAR(64) NOT NULL,
    `shift_instance_id` VARCHAR(64) NOT NULL,
    `outgoing_ca_id` VARCHAR(64) NOT NULL,
    `incoming_ca_id` VARCHAR(64) NOT NULL,
    `handover_at` DATETIME(3) NOT NULL,
    `note` TEXT NULL,
    `reading_snapshots` JSON NOT NULL,
    `total_qty` DECIMAL(12, 3) NOT NULL,
    `total_amount` DECIMAL(14, 2) NOT NULL,
    `created_by_id` VARCHAR(64) NOT NULL,
    `created_at` DATETIME(3) NOT NULL DEFAULT CURRENT_TIMESTAMP(3),

    INDEX `ca_handovers_shift_instance_id_handover_at_idx`(`shift_instance_id`, `handover_at`),
    PRIMARY KEY (`id`)
) DEFAULT CHARACTER SET utf8mb4 COLLATE utf8mb4_unicode_ci;

-- CreateTable
CREATE TABLE `nozzle_shift_readings` (
    `id` VARCHAR(64) NOT NULL,
    `shift_instance_id` VARCHAR(64) NOT NULL,
    `assignment_id` VARCHAR(64) NULL,
    `nozzle_id` VARCHAR(64) NOT NULL,
    `tank_id` VARCHAR(64) NULL,
    `opening_meter` DECIMAL(12, 3) NOT NULL,
    `closing_meter` DECIMAL(12, 3) NULL,
    `testing_qty` DECIMAL(10, 3) NOT NULL DEFAULT 0,
    `rate` DECIMAL(10, 2) NOT NULL,
    `confirmed_by_id` VARCHAR(64) NULL,
    `confirmed_at` DATETIME(3) NULL,
    `version` INTEGER NOT NULL DEFAULT 1,
    `updated_at` DATETIME(3) NOT NULL,

    INDEX `nozzle_shift_readings_shift_instance_id_nozzle_id_idx`(`shift_instance_id`, `nozzle_id`),
    UNIQUE INDEX `nozzle_shift_readings_shift_instance_id_nozzle_id_assignment_key`(`shift_instance_id`, `nozzle_id`, `assignment_id`),
    PRIMARY KEY (`id`)
) DEFAULT CHARACTER SET utf8mb4 COLLATE utf8mb4_unicode_ci;

-- CreateTable
CREATE TABLE `meter_corrections` (
    `id` VARCHAR(64) NOT NULL,
    `reading_id` VARCHAR(64) NOT NULL,
    `field` ENUM('OPENING', 'CLOSING') NOT NULL,
    `old_value` DECIMAL(12, 3) NULL,
    `new_value` DECIMAL(12, 3) NOT NULL,
    `reason` VARCHAR(500) NOT NULL,
    `authorized_by_id` VARCHAR(64) NOT NULL,
    `created_at` DATETIME(3) NOT NULL DEFAULT CURRENT_TIMESTAMP(3),

    INDEX `meter_corrections_reading_id_created_at_idx`(`reading_id`, `created_at`),
    PRIMARY KEY (`id`)
) DEFAULT CHARACTER SET utf8mb4 COLLATE utf8mb4_unicode_ci;

-- CreateTable
CREATE TABLE `fuel_testings` (
    `id` VARCHAR(64) NOT NULL,
    `reading_id` VARCHAR(64) NOT NULL,
    `nozzle_id` VARCHAR(64) NOT NULL,
    `shift_instance_id` VARCHAR(64) NOT NULL,
    `qty` DECIMAL(10, 3) NOT NULL,
    `reason` VARCHAR(255) NOT NULL,
    `authorized_by_id` VARCHAR(64) NOT NULL,
    `created_at` DATETIME(3) NOT NULL DEFAULT CURRENT_TIMESTAMP(3),

    INDEX `fuel_testings_shift_instance_id_nozzle_id_idx`(`shift_instance_id`, `nozzle_id`),
    PRIMARY KEY (`id`)
) DEFAULT CHARACTER SET utf8mb4 COLLATE utf8mb4_unicode_ci;

-- CreateTable
CREATE TABLE `cash_drawer_entries` (
    `id` VARCHAR(64) NOT NULL,
    `station_id` VARCHAR(64) NOT NULL,
    `business_date` DATE NOT NULL,
    `shift_instance_id` VARCHAR(64) NULL,
    `entry_type` ENUM('OPENING', 'CA_CASH', 'CASH_ADDED', 'WITHDRAWN', 'BANK_DEPOSIT', 'CASH_EXPENSE', 'CREDIT_CASH_PAYMENT', 'TRANSFER_IN', 'TRANSFER_OUT', 'REVERSAL') NOT NULL,
    `amount` DECIMAL(14, 2) NOT NULL,
    `denominations` JSON NULL,
    `reverses_entry_id` VARCHAR(64) NULL,
    `source_ref_type` VARCHAR(48) NULL,
    `source_ref_id` VARCHAR(64) NULL,
    `note` VARCHAR(500) NULL,
    `occurred_at` DATETIME(3) NOT NULL DEFAULT CURRENT_TIMESTAMP(3),
    `created_by_id` VARCHAR(64) NOT NULL,
    `created_at` DATETIME(3) NOT NULL DEFAULT CURRENT_TIMESTAMP(3),

    UNIQUE INDEX `cash_drawer_entries_reverses_entry_id_key`(`reverses_entry_id`),
    INDEX `cash_drawer_entries_station_id_business_date_entry_type_idx`(`station_id`, `business_date`, `entry_type`),
    INDEX `cash_drawer_entries_shift_instance_id_idx`(`shift_instance_id`),
    PRIMARY KEY (`id`)
) DEFAULT CHARACTER SET utf8mb4 COLLATE utf8mb4_unicode_ci;

-- CreateTable
CREATE TABLE `ca_shift_settlements` (
    `id` VARCHAR(64) NOT NULL,
    `shift_instance_id` VARCHAR(64) NOT NULL,
    `ca_id` VARCHAR(64) NOT NULL,
    `upi_amount` DECIMAL(14, 2) NOT NULL DEFAULT 0,
    `card_amount` DECIMAL(14, 2) NOT NULL DEFAULT 0,
    `credit_amount` DECIMAL(14, 2) NOT NULL DEFAULT 0,
    `opening_carry_bal` DECIMAL(12, 2) NOT NULL DEFAULT 0,
    `closing_carry_bal` DECIMAL(12, 2) NOT NULL DEFAULT 0,
    `version` INTEGER NOT NULL DEFAULT 1,
    `updated_at` DATETIME(3) NOT NULL,

    UNIQUE INDEX `ca_shift_settlements_shift_instance_id_ca_id_key`(`shift_instance_id`, `ca_id`),
    PRIMARY KEY (`id`)
) DEFAULT CHARACTER SET utf8mb4 COLLATE utf8mb4_unicode_ci;

-- CreateTable
CREATE TABLE `ca_deposits` (
    `id` VARCHAR(64) NOT NULL,
    `shift_instance_id` VARCHAR(64) NOT NULL,
    `settlement_id` VARCHAR(64) NULL,
    `ca_id` VARCHAR(64) NOT NULL,
    `cashier_id` VARCHAR(64) NULL,
    `deposit_type` ENUM('CASH', 'CASH_COINS', 'BANK_TRANSFER') NOT NULL,
    `amount` DECIMAL(14, 2) NOT NULL,
    `denominations` JSON NULL,
    `status` ENUM('PENDING', 'CONFIRMED', 'REJECTED') NOT NULL DEFAULT 'PENDING',
    `receipt_url` VARCHAR(512) NULL,
    `remarks` VARCHAR(500) NULL,
    `reject_reason` VARCHAR(500) NULL,
    `occurred_at` DATETIME(3) NOT NULL DEFAULT CURRENT_TIMESTAMP(3),
    `confirmed_at` DATETIME(3) NULL,
    `created_at` DATETIME(3) NOT NULL DEFAULT CURRENT_TIMESTAMP(3),

    INDEX `ca_deposits_shift_instance_id_status_idx`(`shift_instance_id`, `status`),
    INDEX `ca_deposits_ca_id_occurred_at_idx`(`ca_id`, `occurred_at`),
    PRIMARY KEY (`id`)
) DEFAULT CHARACTER SET utf8mb4 COLLATE utf8mb4_unicode_ci;

-- CreateTable
CREATE TABLE `suppliers` (
    `id` VARCHAR(64) NOT NULL,
    `station_id` VARCHAR(64) NOT NULL,
    `name` VARCHAR(160) NOT NULL,
    `contact` VARCHAR(120) NULL,
    `phone` VARCHAR(32) NULL,
    `type` ENUM('FUEL', 'SERVICES') NOT NULL,
    `created_at` DATETIME(3) NOT NULL DEFAULT CURRENT_TIMESTAMP(3),

    INDEX `suppliers_station_id_type_idx`(`station_id`, `type`),
    PRIMARY KEY (`id`)
) DEFAULT CHARACTER SET utf8mb4 COLLATE utf8mb4_unicode_ci;

-- CreateTable
CREATE TABLE `fuel_deliveries` (
    `id` VARCHAR(64) NOT NULL,
    `tank_id` VARCHAR(64) NOT NULL,
    `supplier_id` VARCHAR(64) NOT NULL,
    `delivery_date` DATE NOT NULL,
    `tanker_no` VARCHAR(64) NOT NULL,
    `invoice_no` VARCHAR(64) NOT NULL,
    `qty_litres` DECIMAL(12, 3) NOT NULL,
    `rate` DECIMAL(10, 2) NOT NULL,
    `total_amount` DECIMAL(14, 2) NOT NULL,
    `paid_amount` DECIMAL(14, 2) NOT NULL DEFAULT 0,
    `status` ENUM('PAID', 'PARTIAL', 'PENDING') NOT NULL DEFAULT 'PENDING',
    `stock_before` DECIMAL(12, 2) NULL,
    `invoice_photo_url` VARCHAR(512) NULL,
    `force_overfill` BOOLEAN NOT NULL DEFAULT false,
    `notes` VARCHAR(500) NULL,
    `created_at` DATETIME(3) NOT NULL DEFAULT CURRENT_TIMESTAMP(3),

    INDEX `fuel_deliveries_tank_id_delivery_date_idx`(`tank_id`, `delivery_date`),
    INDEX `fuel_deliveries_supplier_id_status_idx`(`supplier_id`, `status`),
    PRIMARY KEY (`id`)
) DEFAULT CHARACTER SET utf8mb4 COLLATE utf8mb4_unicode_ci;

-- CreateTable
CREATE TABLE `supplier_payments` (
    `id` VARCHAR(64) NOT NULL,
    `supplier_id` VARCHAR(64) NOT NULL,
    `delivery_id` VARCHAR(64) NULL,
    `amount` DECIMAL(14, 2) NOT NULL,
    `method` VARCHAR(40) NOT NULL,
    `reference_no` VARCHAR(100) NULL,
    `reverses_payment_id` VARCHAR(64) NULL,
    `paid_at` DATETIME(3) NOT NULL,
    `created_at` DATETIME(3) NOT NULL DEFAULT CURRENT_TIMESTAMP(3),

    UNIQUE INDEX `supplier_payments_reverses_payment_id_key`(`reverses_payment_id`),
    INDEX `supplier_payments_supplier_id_paid_at_idx`(`supplier_id`, `paid_at`),
    PRIMARY KEY (`id`)
) DEFAULT CHARACTER SET utf8mb4 COLLATE utf8mb4_unicode_ci;

-- CreateTable
CREATE TABLE `tank_dips` (
    `id` VARCHAR(64) NOT NULL,
    `tank_id` VARCHAR(64) NOT NULL,
    `business_date` DATE NOT NULL,
    `physical_dip_litres` DECIMAL(12, 2) NOT NULL,
    `book_stock_litres` DECIMAL(12, 2) NOT NULL,
    `variation_litres` DECIMAL(12, 2) NOT NULL,
    `recorded_by_id` VARCHAR(64) NOT NULL,
    `recorded_at` DATETIME(3) NOT NULL DEFAULT CURRENT_TIMESTAMP(3),

    INDEX `tank_dips_tank_id_business_date_idx`(`tank_id`, `business_date`),
    PRIMARY KEY (`id`)
) DEFAULT CHARACTER SET utf8mb4 COLLATE utf8mb4_unicode_ci;

-- CreateTable
CREATE TABLE `credit_customers` (
    `id` VARCHAR(64) NOT NULL,
    `station_id` VARCHAR(64) NOT NULL,
    `business_name` VARCHAR(160) NOT NULL,
    `contact_person` VARCHAR(120) NULL,
    `phone` VARCHAR(32) NULL,
    `address` VARCHAR(255) NULL,
    `credit_limit` DECIMAL(14, 2) NOT NULL DEFAULT 0,
    `opening_balance` DECIMAL(14, 2) NOT NULL DEFAULT 0,
    `since_date` DATE NULL,
    `created_at` DATETIME(3) NOT NULL DEFAULT CURRENT_TIMESTAMP(3),

    INDEX `credit_customers_station_id_business_name_idx`(`station_id`, `business_name`),
    PRIMARY KEY (`id`)
) DEFAULT CHARACTER SET utf8mb4 COLLATE utf8mb4_unicode_ci;

-- CreateTable
CREATE TABLE `vehicles` (
    `id` VARCHAR(64) NOT NULL,
    `customer_id` VARCHAR(64) NOT NULL,
    `reg_no` VARCHAR(32) NOT NULL,

    UNIQUE INDEX `vehicles_customer_id_reg_no_key`(`customer_id`, `reg_no`),
    PRIMARY KEY (`id`)
) DEFAULT CHARACTER SET utf8mb4 COLLATE utf8mb4_unicode_ci;

-- CreateTable
CREATE TABLE `credit_transactions` (
    `id` VARCHAR(64) NOT NULL,
    `customer_id` VARCHAR(64) NOT NULL,
    `tx_type` ENUM('SALE', 'PAYMENT', 'REVERSAL') NOT NULL,
    `business_date` DATE NOT NULL,
    `fuel_type` ENUM('MS', 'XP95', 'HSD', 'CNG') NULL,
    `litres` DECIMAL(12, 3) NULL,
    `rate` DECIMAL(10, 2) NULL,
    `amount` DECIMAL(14, 2) NOT NULL,
    `denominations` JSON NULL,
    `vehicle_no` VARCHAR(32) NULL,
    `pump_id` VARCHAR(64) NULL,
    `nozzle_id` VARCHAR(64) NULL,
    `shift_instance_id` VARCHAR(64) NULL,
    `ca_id` VARCHAR(64) NULL,
    `payment_method` VARCHAR(48) NULL,
    `reference_no` VARCHAR(100) NULL,
    `note` VARCHAR(500) NULL,
    `reverses_tx_id` VARCHAR(64) NULL,
    `created_by_id` VARCHAR(64) NOT NULL,
    `created_at` DATETIME(3) NOT NULL DEFAULT CURRENT_TIMESTAMP(3),

    UNIQUE INDEX `credit_transactions_reverses_tx_id_key`(`reverses_tx_id`),
    INDEX `credit_transactions_customer_id_business_date_idx`(`customer_id`, `business_date`),
    INDEX `credit_transactions_business_date_tx_type_idx`(`business_date`, `tx_type`),
    PRIMARY KEY (`id`)
) DEFAULT CHARACTER SET utf8mb4 COLLATE utf8mb4_unicode_ci;

-- CreateTable
CREATE TABLE `expenses` (
    `id` VARCHAR(64) NOT NULL,
    `station_id` VARCHAR(64) NOT NULL,
    `business_date` DATE NOT NULL,
    `category` VARCHAR(64) NOT NULL DEFAULT 'Other expenses',
    `description` VARCHAR(255) NOT NULL,
    `amount` DECIMAL(14, 2) NOT NULL,
    `method` ENUM('CASH', 'UPI', 'BANK', 'CARD') NOT NULL DEFAULT 'CASH',
    `denominations` JSON NULL,
    `paid_by` VARCHAR(120) NULL,
    `note` VARCHAR(500) NULL,
    `receipt_url` VARCHAR(512) NULL,
    `has_receipt` BOOLEAN NOT NULL DEFAULT false,
    `created_at` DATETIME(3) NOT NULL DEFAULT CURRENT_TIMESTAMP(3),

    INDEX `expenses_station_id_business_date_idx`(`station_id`, `business_date`),
    PRIMARY KEY (`id`)
) DEFAULT CHARACTER SET utf8mb4 COLLATE utf8mb4_unicode_ci;

-- CreateTable
CREATE TABLE `daily_sheets` (
    `id` VARCHAR(64) NOT NULL,
    `station_id` VARCHAR(64) NOT NULL,
    `business_date` DATE NOT NULL,
    `lubes_total` DECIMAL(14, 2) NOT NULL DEFAULT 0,
    `nfr_prev_balance` DECIMAL(14, 2) NOT NULL DEFAULT 0,
    `nfr_total` DECIMAL(14, 2) NOT NULL DEFAULT 0,
    `puc_amount` DECIMAL(12, 2) NOT NULL DEFAULT 0,
    `last_balance` DECIMAL(14, 2) NOT NULL DEFAULT 0,
    `tyre_deposit_note` VARCHAR(255) NULL,
    `tyre_deposit_amount` DECIMAL(12, 2) NOT NULL DEFAULT 0,
    `auto_link_digital` BOOLEAN NOT NULL DEFAULT true,
    `locked` BOOLEAN NOT NULL DEFAULT false,
    `locked_at` DATETIME(3) NULL,
    `version` INTEGER NOT NULL DEFAULT 1,
    `updated_at` DATETIME(3) NOT NULL,

    UNIQUE INDEX `daily_sheets_station_id_business_date_key`(`station_id`, `business_date`),
    PRIMARY KEY (`id`)
) DEFAULT CHARACTER SET utf8mb4 COLLATE utf8mb4_unicode_ci;

-- CreateTable
CREATE TABLE `lube_products` (
    `id` VARCHAR(64) NOT NULL,
    `station_id` VARCHAR(64) NOT NULL,
    `sku_code` VARCHAR(64) NOT NULL,
    `canonical_name` VARCHAR(120) NOT NULL,
    `pack_size` VARCHAR(32) NULL,
    `unit` VARCHAR(16) NOT NULL DEFAULT 'pcs',
    `default_rate` DECIMAL(10, 2) NOT NULL,
    `is_active` BOOLEAN NOT NULL DEFAULT true,

    UNIQUE INDEX `lube_products_station_id_sku_code_key`(`station_id`, `sku_code`),
    PRIMARY KEY (`id`)
) DEFAULT CHARACTER SET utf8mb4 COLLATE utf8mb4_unicode_ci;

-- CreateTable
CREATE TABLE `lube_daily_sales` (
    `id` VARCHAR(64) NOT NULL,
    `sheet_id` VARCHAR(64) NOT NULL,
    `product_id` VARCHAR(64) NOT NULL,
    `opening` DECIMAL(10, 2) NOT NULL,
    `closing` DECIMAL(10, 2) NOT NULL,
    `rate` DECIMAL(10, 2) NOT NULL,

    UNIQUE INDEX `lube_daily_sales_sheet_id_product_id_key`(`sheet_id`, `product_id`),
    PRIMARY KEY (`id`)
) DEFAULT CHARACTER SET utf8mb4 COLLATE utf8mb4_unicode_ci;

-- CreateTable
CREATE TABLE `nfr_products` (
    `id` VARCHAR(64) NOT NULL,
    `station_id` VARCHAR(64) NOT NULL,
    `sku_code` VARCHAR(64) NOT NULL,
    `name` VARCHAR(120) NOT NULL,
    `category` ENUM('COLD_DRINKS', 'WATER', 'BATTERY_WATER', 'OTHER') NOT NULL DEFAULT 'OTHER',
    `default_rate` DECIMAL(10, 2) NOT NULL,
    `is_active` BOOLEAN NOT NULL DEFAULT true,

    UNIQUE INDEX `nfr_products_station_id_sku_code_key`(`station_id`, `sku_code`),
    PRIMARY KEY (`id`)
) DEFAULT CHARACTER SET utf8mb4 COLLATE utf8mb4_unicode_ci;

-- CreateTable
CREATE TABLE `nfr_daily_sales` (
    `id` VARCHAR(64) NOT NULL,
    `sheet_id` VARCHAR(64) NOT NULL,
    `product_id` VARCHAR(64) NOT NULL,
    `opening` DECIMAL(10, 2) NOT NULL,
    `closing` DECIMAL(10, 2) NOT NULL,
    `sale_qty` DECIMAL(10, 2) NOT NULL,
    `rate` DECIMAL(10, 2) NOT NULL,
    `value` DECIMAL(12, 2) NOT NULL,

    UNIQUE INDEX `nfr_daily_sales_sheet_id_product_id_key`(`sheet_id`, `product_id`),
    PRIMARY KEY (`id`)
) DEFAULT CHARACTER SET utf8mb4 COLLATE utf8mb4_unicode_ci;

-- CreateTable
CREATE TABLE `daily_digital_terminals` (
    `id` VARCHAR(64) NOT NULL,
    `sheet_id` VARCHAR(64) NOT NULL,
    `provider` ENUM('PAYTM', 'PAYTM_CARD', 'AGS', 'PINELABS', 'XTRAPOWER', 'OTHER') NOT NULL,
    `amount` DECIMAL(14, 2) NOT NULL DEFAULT 0,

    UNIQUE INDEX `daily_digital_terminals_sheet_id_provider_key`(`sheet_id`, `provider`),
    PRIMARY KEY (`id`)
) DEFAULT CHARACTER SET utf8mb4 COLLATE utf8mb4_unicode_ci;

-- CreateTable
CREATE TABLE `daily_fuel_rollups` (
    `id` VARCHAR(64) NOT NULL,
    `station_id` VARCHAR(64) NOT NULL,
    `business_date` DATE NOT NULL,
    `fuel_type` ENUM('MS', 'XP95', 'HSD', 'CNG') NOT NULL,
    `sold_qty` DECIMAL(12, 3) NOT NULL,
    `testing_qty` DECIMAL(10, 3) NOT NULL,
    `sales_amount` DECIMAL(14, 2) NOT NULL,
    `updated_at` DATETIME(3) NOT NULL,

    UNIQUE INDEX `daily_fuel_rollups_station_id_business_date_fuel_type_key`(`station_id`, `business_date`, `fuel_type`),
    PRIMARY KEY (`id`)
) DEFAULT CHARACTER SET utf8mb4 COLLATE utf8mb4_unicode_ci;

-- CreateTable
CREATE TABLE `daily_ca_rollups` (
    `id` VARCHAR(64) NOT NULL,
    `station_id` VARCHAR(64) NOT NULL,
    `business_date` DATE NOT NULL,
    `ca_id` VARCHAR(64) NOT NULL,
    `total_qty` DECIMAL(12, 3) NOT NULL,
    `sales_amount` DECIMAL(14, 2) NOT NULL,
    `cash_due` DECIMAL(14, 2) NOT NULL,
    `cash_deposited` DECIMAL(14, 2) NOT NULL,
    `variance` DECIMAL(14, 2) NOT NULL,
    `updated_at` DATETIME(3) NOT NULL,

    UNIQUE INDEX `daily_ca_rollups_station_id_business_date_ca_id_key`(`station_id`, `business_date`, `ca_id`),
    PRIMARY KEY (`id`)
) DEFAULT CHARACTER SET utf8mb4 COLLATE utf8mb4_unicode_ci;

-- CreateTable
CREATE TABLE `reminders` (
    `id` VARCHAR(64) NOT NULL,
    `station_id` VARCHAR(64) NOT NULL,
    `assignee_id` VARCHAR(64) NULL,
    `title` VARCHAR(160) NOT NULL,
    `description` VARCHAR(500) NULL,
    `category` VARCHAR(64) NOT NULL,
    `due_date` DATE NOT NULL,
    `due_time` CHAR(5) NULL,
    `priority` ENUM('HIGH', 'MEDIUM', 'LOW') NOT NULL DEFAULT 'MEDIUM',
    `recurrence` ENUM('NONE', 'DAILY', 'WEEKLY', 'MONTHLY', 'YEARLY') NOT NULL DEFAULT 'NONE',
    `done` BOOLEAN NOT NULL DEFAULT false,
    `created_at` DATETIME(3) NOT NULL DEFAULT CURRENT_TIMESTAMP(3),

    INDEX `reminders_station_id_due_date_done_idx`(`station_id`, `due_date`, `done`),
    PRIMARY KEY (`id`)
) DEFAULT CHARACTER SET utf8mb4 COLLATE utf8mb4_unicode_ci;

-- CreateTable
CREATE TABLE `daily_tasks` (
    `id` VARCHAR(64) NOT NULL,
    `station_id` VARCHAR(64) NOT NULL,
    `assignee_id` VARCHAR(64) NULL,
    `business_date` DATE NOT NULL,
    `title` VARCHAR(200) NOT NULL,
    `due_time` CHAR(5) NULL,
    `done` BOOLEAN NOT NULL DEFAULT false,
    `done_at` DATETIME(3) NULL,
    `created_at` DATETIME(3) NOT NULL DEFAULT CURRENT_TIMESTAMP(3),

    INDEX `daily_tasks_station_id_business_date_assignee_id_idx`(`station_id`, `business_date`, `assignee_id`),
    PRIMARY KEY (`id`)
) DEFAULT CHARACTER SET utf8mb4 COLLATE utf8mb4_unicode_ci;

-- CreateTable
CREATE TABLE `task_updates` (
    `id` VARCHAR(64) NOT NULL,
    `task_id` VARCHAR(64) NOT NULL,
    `comment` VARCHAR(500) NULL,
    `photo_url` VARCHAR(512) NULL,
    `updated_by_id` VARCHAR(64) NOT NULL,
    `created_at` DATETIME(3) NOT NULL DEFAULT CURRENT_TIMESTAMP(3),

    INDEX `task_updates_task_id_created_at_idx`(`task_id`, `created_at`),
    PRIMARY KEY (`id`)
) DEFAULT CHARACTER SET utf8mb4 COLLATE utf8mb4_unicode_ci;

-- CreateTable
CREATE TABLE `upload_batches` (
    `id` VARCHAR(64) NOT NULL,
    `station_id` VARCHAR(64) NOT NULL,
    `category` VARCHAR(64) NOT NULL,
    `file_name` VARCHAR(255) NOT NULL,
    `file_url` VARCHAR(512) NULL,
    `kind` VARCHAR(24) NOT NULL,
    `size_kb` INTEGER NOT NULL,
    `status` ENUM('STAGED', 'APPROVED', 'REJECTED') NOT NULL DEFAULT 'STAGED',
    `uploaded_by_id` VARCHAR(64) NOT NULL,
    `reviewed_by_id` VARCHAR(64) NULL,
    `reviewed_at` DATETIME(3) NULL,
    `created_at` DATETIME(3) NOT NULL DEFAULT CURRENT_TIMESTAMP(3),

    INDEX `upload_batches_station_id_status_idx`(`station_id`, `status`),
    PRIMARY KEY (`id`)
) DEFAULT CHARACTER SET utf8mb4 COLLATE utf8mb4_unicode_ci;

-- CreateTable
CREATE TABLE `upload_batch_rows` (
    `id` VARCHAR(64) NOT NULL,
    `batch_id` VARCHAR(64) NOT NULL,
    `row_num` INTEGER NOT NULL,
    `raw_payload` JSON NOT NULL,
    `validation_status` ENUM('VALID', 'ERROR') NOT NULL,
    `error_message` VARCHAR(500) NULL,

    UNIQUE INDEX `upload_batch_rows_batch_id_row_num_key`(`batch_id`, `row_num`),
    PRIMARY KEY (`id`)
) DEFAULT CHARACTER SET utf8mb4 COLLATE utf8mb4_unicode_ci;

-- CreateTable
CREATE TABLE `notifications` (
    `id` VARCHAR(64) NOT NULL,
    `station_id` VARCHAR(64) NOT NULL,
    `user_id` VARCHAR(64) NULL,
    `type` VARCHAR(48) NOT NULL,
    `title` VARCHAR(255) NOT NULL,
    `link_path` VARCHAR(160) NULL,
    `shift_code` VARCHAR(8) NULL,
    `read_at` DATETIME(3) NULL,
    `created_at` DATETIME(3) NOT NULL DEFAULT CURRENT_TIMESTAMP(3),

    INDEX `notifications_station_id_user_id_read_at_idx`(`station_id`, `user_id`, `read_at`),
    PRIMARY KEY (`id`)
) DEFAULT CHARACTER SET utf8mb4 COLLATE utf8mb4_unicode_ci;

-- CreateTable
CREATE TABLE `audit_logs` (
    `id` VARCHAR(64) NOT NULL,
    `station_id` VARCHAR(64) NOT NULL,
    `actor_id` VARCHAR(64) NULL,
    `entity_type` VARCHAR(64) NOT NULL,
    `entity_id` VARCHAR(64) NOT NULL,
    `action` VARCHAR(64) NOT NULL,
    `before_state` JSON NULL,
    `after_state` JSON NULL,
    `reason` VARCHAR(500) NULL,
    `created_at` DATETIME(3) NOT NULL DEFAULT CURRENT_TIMESTAMP(3),

    INDEX `audit_logs_station_id_entity_type_entity_id_idx`(`station_id`, `entity_type`, `entity_id`),
    INDEX `audit_logs_station_id_created_at_idx`(`station_id`, `created_at`),
    PRIMARY KEY (`id`)
) DEFAULT CHARACTER SET utf8mb4 COLLATE utf8mb4_unicode_ci;

-- AddForeignKey
ALTER TABLE `users` ADD CONSTRAINT `users_station_id_fkey` FOREIGN KEY (`station_id`) REFERENCES `stations`(`id`) ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE `users` ADD CONSTRAINT `users_employee_id_fkey` FOREIGN KEY (`employee_id`) REFERENCES `employees`(`id`) ON DELETE SET NULL ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE `sessions` ADD CONSTRAINT `sessions_user_id_fkey` FOREIGN KEY (`user_id`) REFERENCES `users`(`id`) ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE `idempotency_keys` ADD CONSTRAINT `idempotency_keys_station_id_fkey` FOREIGN KEY (`station_id`) REFERENCES `stations`(`id`) ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE `shift_definitions` ADD CONSTRAINT `shift_definitions_station_id_fkey` FOREIGN KEY (`station_id`) REFERENCES `stations`(`id`) ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE `fuel_prices` ADD CONSTRAINT `fuel_prices_station_id_fkey` FOREIGN KEY (`station_id`) REFERENCES `stations`(`id`) ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE `shift_instances` ADD CONSTRAINT `shift_instances_station_id_fkey` FOREIGN KEY (`station_id`) REFERENCES `stations`(`id`) ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE `tanks` ADD CONSTRAINT `tanks_station_id_fkey` FOREIGN KEY (`station_id`) REFERENCES `stations`(`id`) ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE `pumps` ADD CONSTRAINT `pumps_station_id_fkey` FOREIGN KEY (`station_id`) REFERENCES `stations`(`id`) ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE `nozzles` ADD CONSTRAINT `nozzles_pump_id_fkey` FOREIGN KEY (`pump_id`) REFERENCES `pumps`(`id`) ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE `nozzles` ADD CONSTRAINT `nozzles_tank_id_fkey` FOREIGN KEY (`tank_id`) REFERENCES `tanks`(`id`) ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE `employees` ADD CONSTRAINT `employees_station_id_fkey` FOREIGN KEY (`station_id`) REFERENCES `stations`(`id`) ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE `employee_documents` ADD CONSTRAINT `employee_documents_employee_id_fkey` FOREIGN KEY (`employee_id`) REFERENCES `employees`(`id`) ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE `attendance_records` ADD CONSTRAINT `attendance_records_employee_id_fkey` FOREIGN KEY (`employee_id`) REFERENCES `employees`(`id`) ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE `payroll_adjustments` ADD CONSTRAINT `payroll_adjustments_employee_id_fkey` FOREIGN KEY (`employee_id`) REFERENCES `employees`(`id`) ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE `salary_payments` ADD CONSTRAINT `salary_payments_employee_id_fkey` FOREIGN KEY (`employee_id`) REFERENCES `employees`(`id`) ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE `pump_assignments` ADD CONSTRAINT `pump_assignments_shift_instance_id_fkey` FOREIGN KEY (`shift_instance_id`) REFERENCES `shift_instances`(`id`) ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE `pump_assignments` ADD CONSTRAINT `pump_assignments_pump_id_fkey` FOREIGN KEY (`pump_id`) REFERENCES `pumps`(`id`) ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE `pump_assignments` ADD CONSTRAINT `pump_assignments_nozzle_id_fkey` FOREIGN KEY (`nozzle_id`) REFERENCES `nozzles`(`id`) ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE `pump_assignments` ADD CONSTRAINT `pump_assignments_ca_id_fkey` FOREIGN KEY (`ca_id`) REFERENCES `employees`(`id`) ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE `ca_handovers` ADD CONSTRAINT `ca_handovers_assignment_id_fkey` FOREIGN KEY (`assignment_id`) REFERENCES `pump_assignments`(`id`) ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE `ca_handovers` ADD CONSTRAINT `ca_handovers_shift_instance_id_fkey` FOREIGN KEY (`shift_instance_id`) REFERENCES `shift_instances`(`id`) ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE `ca_handovers` ADD CONSTRAINT `ca_handovers_outgoing_ca_id_fkey` FOREIGN KEY (`outgoing_ca_id`) REFERENCES `employees`(`id`) ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE `ca_handovers` ADD CONSTRAINT `ca_handovers_incoming_ca_id_fkey` FOREIGN KEY (`incoming_ca_id`) REFERENCES `employees`(`id`) ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE `ca_handovers` ADD CONSTRAINT `ca_handovers_created_by_id_fkey` FOREIGN KEY (`created_by_id`) REFERENCES `users`(`id`) ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE `nozzle_shift_readings` ADD CONSTRAINT `nozzle_shift_readings_shift_instance_id_fkey` FOREIGN KEY (`shift_instance_id`) REFERENCES `shift_instances`(`id`) ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE `nozzle_shift_readings` ADD CONSTRAINT `nozzle_shift_readings_assignment_id_fkey` FOREIGN KEY (`assignment_id`) REFERENCES `pump_assignments`(`id`) ON DELETE SET NULL ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE `nozzle_shift_readings` ADD CONSTRAINT `nozzle_shift_readings_nozzle_id_fkey` FOREIGN KEY (`nozzle_id`) REFERENCES `nozzles`(`id`) ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE `nozzle_shift_readings` ADD CONSTRAINT `nozzle_shift_readings_tank_id_fkey` FOREIGN KEY (`tank_id`) REFERENCES `tanks`(`id`) ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE `nozzle_shift_readings` ADD CONSTRAINT `nozzle_shift_readings_confirmed_by_id_fkey` FOREIGN KEY (`confirmed_by_id`) REFERENCES `users`(`id`) ON DELETE SET NULL ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE `meter_corrections` ADD CONSTRAINT `meter_corrections_reading_id_fkey` FOREIGN KEY (`reading_id`) REFERENCES `nozzle_shift_readings`(`id`) ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE `meter_corrections` ADD CONSTRAINT `meter_corrections_authorized_by_id_fkey` FOREIGN KEY (`authorized_by_id`) REFERENCES `users`(`id`) ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE `fuel_testings` ADD CONSTRAINT `fuel_testings_reading_id_fkey` FOREIGN KEY (`reading_id`) REFERENCES `nozzle_shift_readings`(`id`) ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE `fuel_testings` ADD CONSTRAINT `fuel_testings_nozzle_id_fkey` FOREIGN KEY (`nozzle_id`) REFERENCES `nozzles`(`id`) ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE `fuel_testings` ADD CONSTRAINT `fuel_testings_shift_instance_id_fkey` FOREIGN KEY (`shift_instance_id`) REFERENCES `shift_instances`(`id`) ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE `fuel_testings` ADD CONSTRAINT `fuel_testings_authorized_by_id_fkey` FOREIGN KEY (`authorized_by_id`) REFERENCES `users`(`id`) ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE `cash_drawer_entries` ADD CONSTRAINT `cash_drawer_entries_station_id_fkey` FOREIGN KEY (`station_id`) REFERENCES `stations`(`id`) ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE `cash_drawer_entries` ADD CONSTRAINT `cash_drawer_entries_shift_instance_id_fkey` FOREIGN KEY (`shift_instance_id`) REFERENCES `shift_instances`(`id`) ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE `cash_drawer_entries` ADD CONSTRAINT `cash_drawer_entries_created_by_id_fkey` FOREIGN KEY (`created_by_id`) REFERENCES `users`(`id`) ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE `cash_drawer_entries` ADD CONSTRAINT `cash_drawer_entries_reverses_entry_id_fkey` FOREIGN KEY (`reverses_entry_id`) REFERENCES `cash_drawer_entries`(`id`) ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE `ca_shift_settlements` ADD CONSTRAINT `ca_shift_settlements_shift_instance_id_fkey` FOREIGN KEY (`shift_instance_id`) REFERENCES `shift_instances`(`id`) ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE `ca_shift_settlements` ADD CONSTRAINT `ca_shift_settlements_ca_id_fkey` FOREIGN KEY (`ca_id`) REFERENCES `employees`(`id`) ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE `ca_deposits` ADD CONSTRAINT `ca_deposits_shift_instance_id_fkey` FOREIGN KEY (`shift_instance_id`) REFERENCES `shift_instances`(`id`) ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE `ca_deposits` ADD CONSTRAINT `ca_deposits_settlement_id_fkey` FOREIGN KEY (`settlement_id`) REFERENCES `ca_shift_settlements`(`id`) ON DELETE SET NULL ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE `ca_deposits` ADD CONSTRAINT `ca_deposits_ca_id_fkey` FOREIGN KEY (`ca_id`) REFERENCES `employees`(`id`) ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE `ca_deposits` ADD CONSTRAINT `ca_deposits_cashier_id_fkey` FOREIGN KEY (`cashier_id`) REFERENCES `employees`(`id`) ON DELETE SET NULL ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE `suppliers` ADD CONSTRAINT `suppliers_station_id_fkey` FOREIGN KEY (`station_id`) REFERENCES `stations`(`id`) ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE `fuel_deliveries` ADD CONSTRAINT `fuel_deliveries_tank_id_fkey` FOREIGN KEY (`tank_id`) REFERENCES `tanks`(`id`) ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE `fuel_deliveries` ADD CONSTRAINT `fuel_deliveries_supplier_id_fkey` FOREIGN KEY (`supplier_id`) REFERENCES `suppliers`(`id`) ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE `supplier_payments` ADD CONSTRAINT `supplier_payments_supplier_id_fkey` FOREIGN KEY (`supplier_id`) REFERENCES `suppliers`(`id`) ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE `supplier_payments` ADD CONSTRAINT `supplier_payments_delivery_id_fkey` FOREIGN KEY (`delivery_id`) REFERENCES `fuel_deliveries`(`id`) ON DELETE SET NULL ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE `supplier_payments` ADD CONSTRAINT `supplier_payments_reverses_payment_id_fkey` FOREIGN KEY (`reverses_payment_id`) REFERENCES `supplier_payments`(`id`) ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE `tank_dips` ADD CONSTRAINT `tank_dips_tank_id_fkey` FOREIGN KEY (`tank_id`) REFERENCES `tanks`(`id`) ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE `tank_dips` ADD CONSTRAINT `tank_dips_recorded_by_id_fkey` FOREIGN KEY (`recorded_by_id`) REFERENCES `users`(`id`) ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE `credit_customers` ADD CONSTRAINT `credit_customers_station_id_fkey` FOREIGN KEY (`station_id`) REFERENCES `stations`(`id`) ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE `vehicles` ADD CONSTRAINT `vehicles_customer_id_fkey` FOREIGN KEY (`customer_id`) REFERENCES `credit_customers`(`id`) ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE `credit_transactions` ADD CONSTRAINT `credit_transactions_customer_id_fkey` FOREIGN KEY (`customer_id`) REFERENCES `credit_customers`(`id`) ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE `credit_transactions` ADD CONSTRAINT `credit_transactions_pump_id_fkey` FOREIGN KEY (`pump_id`) REFERENCES `pumps`(`id`) ON DELETE SET NULL ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE `credit_transactions` ADD CONSTRAINT `credit_transactions_nozzle_id_fkey` FOREIGN KEY (`nozzle_id`) REFERENCES `nozzles`(`id`) ON DELETE SET NULL ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE `credit_transactions` ADD CONSTRAINT `credit_transactions_shift_instance_id_fkey` FOREIGN KEY (`shift_instance_id`) REFERENCES `shift_instances`(`id`) ON DELETE SET NULL ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE `credit_transactions` ADD CONSTRAINT `credit_transactions_ca_id_fkey` FOREIGN KEY (`ca_id`) REFERENCES `employees`(`id`) ON DELETE SET NULL ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE `credit_transactions` ADD CONSTRAINT `credit_transactions_created_by_id_fkey` FOREIGN KEY (`created_by_id`) REFERENCES `users`(`id`) ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE `credit_transactions` ADD CONSTRAINT `credit_transactions_reverses_tx_id_fkey` FOREIGN KEY (`reverses_tx_id`) REFERENCES `credit_transactions`(`id`) ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE `expenses` ADD CONSTRAINT `expenses_station_id_fkey` FOREIGN KEY (`station_id`) REFERENCES `stations`(`id`) ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE `daily_sheets` ADD CONSTRAINT `daily_sheets_station_id_fkey` FOREIGN KEY (`station_id`) REFERENCES `stations`(`id`) ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE `lube_products` ADD CONSTRAINT `lube_products_station_id_fkey` FOREIGN KEY (`station_id`) REFERENCES `stations`(`id`) ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE `lube_daily_sales` ADD CONSTRAINT `lube_daily_sales_sheet_id_fkey` FOREIGN KEY (`sheet_id`) REFERENCES `daily_sheets`(`id`) ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE `lube_daily_sales` ADD CONSTRAINT `lube_daily_sales_product_id_fkey` FOREIGN KEY (`product_id`) REFERENCES `lube_products`(`id`) ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE `nfr_products` ADD CONSTRAINT `nfr_products_station_id_fkey` FOREIGN KEY (`station_id`) REFERENCES `stations`(`id`) ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE `nfr_daily_sales` ADD CONSTRAINT `nfr_daily_sales_sheet_id_fkey` FOREIGN KEY (`sheet_id`) REFERENCES `daily_sheets`(`id`) ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE `nfr_daily_sales` ADD CONSTRAINT `nfr_daily_sales_product_id_fkey` FOREIGN KEY (`product_id`) REFERENCES `nfr_products`(`id`) ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE `daily_digital_terminals` ADD CONSTRAINT `daily_digital_terminals_sheet_id_fkey` FOREIGN KEY (`sheet_id`) REFERENCES `daily_sheets`(`id`) ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE `daily_fuel_rollups` ADD CONSTRAINT `daily_fuel_rollups_station_id_fkey` FOREIGN KEY (`station_id`) REFERENCES `stations`(`id`) ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE `daily_ca_rollups` ADD CONSTRAINT `daily_ca_rollups_station_id_fkey` FOREIGN KEY (`station_id`) REFERENCES `stations`(`id`) ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE `daily_ca_rollups` ADD CONSTRAINT `daily_ca_rollups_ca_id_fkey` FOREIGN KEY (`ca_id`) REFERENCES `employees`(`id`) ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE `reminders` ADD CONSTRAINT `reminders_station_id_fkey` FOREIGN KEY (`station_id`) REFERENCES `stations`(`id`) ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE `reminders` ADD CONSTRAINT `reminders_assignee_id_fkey` FOREIGN KEY (`assignee_id`) REFERENCES `employees`(`id`) ON DELETE SET NULL ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE `daily_tasks` ADD CONSTRAINT `daily_tasks_station_id_fkey` FOREIGN KEY (`station_id`) REFERENCES `stations`(`id`) ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE `daily_tasks` ADD CONSTRAINT `daily_tasks_assignee_id_fkey` FOREIGN KEY (`assignee_id`) REFERENCES `employees`(`id`) ON DELETE SET NULL ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE `task_updates` ADD CONSTRAINT `task_updates_task_id_fkey` FOREIGN KEY (`task_id`) REFERENCES `daily_tasks`(`id`) ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE `task_updates` ADD CONSTRAINT `task_updates_updated_by_id_fkey` FOREIGN KEY (`updated_by_id`) REFERENCES `users`(`id`) ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE `upload_batches` ADD CONSTRAINT `upload_batches_station_id_fkey` FOREIGN KEY (`station_id`) REFERENCES `stations`(`id`) ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE `upload_batches` ADD CONSTRAINT `upload_batches_uploaded_by_id_fkey` FOREIGN KEY (`uploaded_by_id`) REFERENCES `users`(`id`) ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE `upload_batches` ADD CONSTRAINT `upload_batches_reviewed_by_id_fkey` FOREIGN KEY (`reviewed_by_id`) REFERENCES `users`(`id`) ON DELETE SET NULL ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE `upload_batch_rows` ADD CONSTRAINT `upload_batch_rows_batch_id_fkey` FOREIGN KEY (`batch_id`) REFERENCES `upload_batches`(`id`) ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE `notifications` ADD CONSTRAINT `notifications_station_id_fkey` FOREIGN KEY (`station_id`) REFERENCES `stations`(`id`) ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE `notifications` ADD CONSTRAINT `notifications_user_id_fkey` FOREIGN KEY (`user_id`) REFERENCES `users`(`id`) ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE `audit_logs` ADD CONSTRAINT `audit_logs_station_id_fkey` FOREIGN KEY (`station_id`) REFERENCES `stations`(`id`) ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE `audit_logs` ADD CONSTRAINT `audit_logs_actor_id_fkey` FOREIGN KEY (`actor_id`) REFERENCES `users`(`id`) ON DELETE SET NULL ON UPDATE CASCADE;
