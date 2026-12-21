library ieee;
use ieee.std_logic_1164.all;

-- Capa estructural: una instancia de controller.
entity demo_top is
    generic (TICK_CYCLES : positive := 6750000);
    port (clk : in std_logic; led : out std_logic);
end entity;

architecture structural of demo_top is
    signal reset : std_logic := '1';
begin
    process(clk) begin
        if rising_edge(clk) then reset <= '0'; end if;
    end process;
    u_controller : entity work.controller
        generic map (TICK_CYCLES => TICK_CYCLES)
        port map (clk => clk, reset => reset, led => led);
end architecture;
