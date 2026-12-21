-- Barrido de LEDs · Tang Nano 9K
-- Autor: Roly S. Gutierrez Benito · FPGAeduDesign · https://rsgbmint.github.io/en/
library ieee;
use ieee.std_logic_1164.all;

-- Patrón de LEDs: led(N - 1) es el primer dígito de la secuencia.
entity led_pattern is
    generic (N : positive := 6; ACTIVE_LOW : boolean := true);
    port (
        phase : in std_logic_vector(1 downto 0);
        lit : in natural range 0 to N;
        led : out std_logic_vector(N - 1 downto 0)
    );
end entity;

architecture rtl of led_pattern is
    signal pattern : std_logic_vector(N - 1 downto 0);
begin
    process(all) begin
        pattern <= (others => '0');
        for i in 0 to N - 1 loop
            if (phase = "01" and i >= N - lit) or (phase = "10" and i < lit) then pattern(i) <= '1'; end if;
        end loop;
    end process;
    led <= not pattern when ACTIVE_LOW else pattern;
end architecture;
