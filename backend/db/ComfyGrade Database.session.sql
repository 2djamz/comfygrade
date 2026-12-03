/*Study locations database*/
CREATE TABLE IF NOT EXISTS locations (
  id              INT AUTO_INCREMENT PRIMARY KEY,
  building_name   VARCHAR(100) NOT NULL,
  floor_desc      VARCHAR(180),
  seating_min     INT,
  seating_max     INT,
  seating_type    VARCHAR(255),
  outlets_min     INT,
  outlets_max     INT,
  outlets_desc    VARCHAR(100),
  noise_level     ENUM('quiet','moderate','lively') NOT NULL DEFAULT 'moderate',
  noise_notes     VARCHAR(255),
  hours_mon_thurs   VARCHAR(60),
  hours_friday   VARCHAR(60),
  hours_saturday  VARCHAR(60),
  hours_sunday  VARCHAR(60),
  access_type     VARCHAR(120),
  notes           TEXT,
  lat             DECIMAL(9,6),
  lng             DECIMAL(9,6),
  created_at      TIMESTAMP DEFAULT CURRENT_TIMESTAMP,
  updated_at      TIMESTAMP DEFAULT CURRENT_TIMESTAMP ON UPDATE CURRENT_TIMESTAMP
);

/*Location ratings database*/
CREATE TABLE IF NOT EXISTS ratings (
  id                  INT AUTO_INCREMENT PRIMARY KEY,
  location_id         INT NOT NULL,
  user_id             INT,
  amenities_rating    TINYINT,
  noise_rating        TINYINT,
  busyness_rating     TINYINT,
  cleanliness_rating  TINYINT,
  comment             TEXT,
  created_at          TIMESTAMP DEFAULT CURRENT_TIMESTAMP,
  FOREIGN KEY (location_id) REFERENCES locations(id) ON DELETE CASCADE
);

/*Check-in database*/
CREATE TABLE IF NOT EXISTS check_ins (
  id              INT AUTO_INCREMENT PRIMARY KEY,
  location_id     INT NOT NULL,
  user_id         INT,
  checked_in_at   TIMESTAMP DEFAULT CURRENT_TIMESTAMP,
  FOREIGN KEY (location_id) REFERENCES locations(id) ON DELETE CASCADE
);
/*User accounts database*/
CREATE TABLE IF NOT EXISTS users (
  id              INT AUTO_INCREMENT PRIMARY KEY,
  name            VARCHAR(100) NOT NULL,
  email           VARCHAR(150) NOT NULL UNIQUE,
  password_hash   VARCHAR(255) NOT NULL,
  created_at      TIMESTAMP DEFAULT CURRENT_TIMESTAMP
);
