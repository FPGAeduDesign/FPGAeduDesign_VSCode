-- Barrido de LEDs · Tang Nano 9K
-- Autor: Roly S. Gutierrez Benito · FPGAeduDesign · https://rsgbmint.github.io/en/
library ieee;
use ieee.std_logic_1164.all;

-- Reinicio al encender: reset = '1' solo durante el primer ciclo de reloj.
entity reset_gen is
    port (clk : in std_logic; reset : out std_logic);
end entity;

architecture rtl of reset_gen is
    signal held : std_logic := '1';
begin
    process(clk) begin
        if rising_edge(clk) then held <= '0'; end if;
    end process;
    reset <= held;
end architecture;
