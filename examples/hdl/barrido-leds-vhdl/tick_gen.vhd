-- Barrido de LEDs · Tang Nano 9K
-- Autor: Roly S. Gutierrez Benito · FPGAeduDesign · https://rsgbmint.github.io/en/
library ieee;
use ieee.std_logic_1164.all;

-- Divisor de reloj: tick = '1' durante un ciclo cada CYCLES ciclos.
entity tick_gen is
    generic (CYCLES : positive := 4050000);
    port (clk : in std_logic; reset : in std_logic; tick : out std_logic);
end entity;

architecture rtl of tick_gen is
    signal count : natural range 0 to CYCLES - 1 := 0;
begin
    process(clk) begin
        if rising_edge(clk) then
            if reset = '1' or count = CYCLES - 1 then count <= 0; else count <= count + 1; end if;
        end if;
    end process;
    tick <= '1' when count = CYCLES - 1 and reset = '0' else '0';
end architecture;
