\getenv area_password AREA_DB_PASSWORD
CREATE ROLE area LOGIN PASSWORD :'area_password';
ALTER DATABASE area OWNER TO area;
